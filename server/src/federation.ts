// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Crossplay (phase 3.6): servers that trust each other let their players sit
 * at each other's tables. No central server.
 *
 * - Every server has an Ed25519 key pair (RFC 8032), published with its
 *   protocol version at /.well-known/romme (RFC 8615).
 * - A player's home server issues a short-lived signed *pass*; the app shows it
 *   to the foreign server, which checks the signature with the home server's key.
 *   Players of other servers are "account-id@server".
 * - Server-to-server requests are signed as HTTP Message Signatures (RFC 9421)
 *   over method, target URI and Content-Digest (RFC 9530).
 * - Trust: partners the operator adds (romme-admin trust-add) and, if switched on,
 *   every server of the public list servers.json (checked by key fingerprint).
 */
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, sign, verify, type KeyObject } from 'node:crypto';
import type { Kysely } from 'kysely';
import type { Database } from './db';

/** Published as `protocol` – stays 1 so that 3.5.0 servers keep talking to us (stage 1). */
export const FEDERATION_PROTOCOL = 1;
/**
 * Highest protocol this server speaks, published as `protocolMax`. 2 = stage 2 (3.6.0): lobby,
 * friends and search across partner servers; only used with partners that also speak 2.
 */
export const FEDERATION_PROTOCOL_MAX = 2;
export const PASS_TTL_MS = 5 * 60_000;
/** Allowed clock difference between servers. */
const SKEW_MS = 5 * 60_000;
export const PUBLIC_LIST_URL = 'https://raw.githubusercontent.com/JonasVerzockt/Romme/main/servers.json';

const b64url = (b: Buffer) => b.toString('base64url');

/** "host[:port]" of a server address (what follows "@" in a remote account). */
export function serverIdOf(url: string): string {
  return new URL(url).host.toLowerCase();
}

/** A plausible server id: a host name with an optional port. */
export function isServerId(s: string): boolean {
  return /^[a-z0-9.-]{1,253}(:[0-9]{1,5})?$/.test(s) && !s.startsWith('.') && !s.includes('..');
}

export interface Identity {
  server: string;
  /** Raw Ed25519 public key, base64url. */
  publicKey: string;
  fingerprint: string;
  privateKey: KeyObject;
}

/** SHA-256 of the raw public key, as 16 groups of 4 hex digits (shown to operators). */
export function fingerprintOf(publicKeyB64: string): string {
  const hex = createHash('sha256').update(Buffer.from(publicKeyB64, 'base64url')).digest('hex');
  return hex.slice(0, 64).match(/.{4}/g)!.join(':');
}

function publicKeyObject(raw: string): KeyObject {
  return createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: raw }, format: 'jwk' });
}

/** The server's key pair, created once and kept in the database. */
export async function loadIdentity(db: Kysely<Database>, publicUrl: string): Promise<Identity> {
  const row = await db.selectFrom('server_keys').select('value').where('name', '=', 'identity').executeTakeFirst();
  let stored = row ? ((typeof row.value === 'string' ? JSON.parse(row.value) : row.value) as { publicKey: string; privateKey: string }) : null;
  if (!stored) {
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    stored = {
      publicKey: publicKey.export({ format: 'jwk' }).x!,
      privateKey: privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(),
    };
    await db
      .insertInto('server_keys')
      .values({ name: 'identity', value: JSON.stringify(stored) })
      .onConflict((oc) => oc.column('name').doNothing())
      .execute();
    return loadIdentity(db, publicUrl);
  }
  return {
    server: serverIdOf(publicUrl),
    publicKey: stored.publicKey,
    fingerprint: fingerprintOf(stored.publicKey),
    privateKey: createPrivateKey(stored.privateKey),
  };
}

// ---------------------------------------------------------------------------
// Passes (home server → app → foreign server)
// ---------------------------------------------------------------------------

export interface Pass {
  v: 1;
  /** Home server. */
  iss: string;
  /** Foreign server the pass is for. */
  aud: string;
  /** Account at the home server. */
  sub: string;
  name: string;
  iat: number;
  exp: number;
  nonce: string;
}

export function issuePass(id: Identity, aud: string, sub: string, name: string, now = Date.now()): string {
  const pass: Pass = { v: 1, iss: id.server, aud, sub, name, iat: now, exp: now + PASS_TTL_MS, nonce: b64url(randomBytes(12)) };
  const body = b64url(Buffer.from(JSON.stringify(pass)));
  return `${body}.${b64url(sign(null, Buffer.from(body), id.privateKey))}`;
}

export class FederationError extends Error {
  constructor(readonly code: 'pass_invalid' | 'not_trusted' | 'server_unreachable' | 'incompatible' | 'signature_invalid') {
    super(code);
  }
}

// ---------------------------------------------------------------------------
// Other servers: keys and trust
// ---------------------------------------------------------------------------

export interface ServerInfo {
  software: 'romme-server';
  version: string;
  protocol: number;
  /** Highest protocol the server speaks (from 3.6.0); absent = `protocol`. */
  protocolMax?: number;
  server: string;
  publicKey: string;
  fingerprint: string;
}

export interface PublicListEntry {
  name: string;
  url: string;
  fingerprint: string;
  language?: string;
  region?: string;
  contact?: string;
  privacyUrl?: string;
}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export class Federation {
  private readonly infos = new Map<string, { info: ServerInfo; at: number }>();
  private list: { entries: PublicListEntry[]; at: number } | null = null;
  private readonly seenNonces = new Map<string, number>();

  constructor(
    private readonly db: Kysely<Database>,
    readonly identity: Identity,
    private readonly opts: { trustPublicList: boolean; fetch?: Fetch; listUrl?: string } = { trustPublicList: false },
  ) {}

  private get fetch(): Fetch {
    return this.opts.fetch ?? ((url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(10_000) }));
  }

  /** /.well-known/romme of another server (cached for an hour). */
  async infoOf(server: string): Promise<ServerInfo> {
    const hit = this.infos.get(server);
    if (hit && Date.now() - hit.at < 3_600_000) return hit.info;
    let info: ServerInfo;
    try {
      const res = await this.fetch(`https://${server}/.well-known/romme`);
      if (!res.ok) throw new Error(String(res.status));
      info = (await res.json()) as ServerInfo;
    } catch {
      throw new FederationError('server_unreachable');
    }
    if (info.software !== 'romme-server' || info.server !== server || typeof info.publicKey !== 'string') {
      throw new FederationError('incompatible');
    }
    if (!(Number(info.protocol) >= FEDERATION_PROTOCOL)) throw new FederationError('incompatible');
    this.infos.set(server, { info, at: Date.now() });
    return info;
  }

  /** The public list servers.json (cached for 6 hours; empty when GitHub is not reachable). */
  async publicList(): Promise<PublicListEntry[]> {
    if (this.list && Date.now() - this.list.at < 6 * 3_600_000) return this.list.entries;
    try {
      const res = await this.fetch(this.opts.listUrl ?? PUBLIC_LIST_URL);
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { servers?: PublicListEntry[] };
      const entries = (data.servers ?? []).filter((e) => typeof e.url === 'string' && typeof e.fingerprint === 'string');
      this.list = { entries, at: Date.now() };
    } catch {
      this.list = { entries: this.list?.entries ?? [], at: Date.now() - 5 * 3_600_000 }; // try again in an hour
    }
    return this.list.entries;
  }

  async partners(): Promise<string[]> {
    return (await this.db.selectFrom('trusted_servers').select('server').orderBy('server').execute()).map((r) => r.server);
  }

  /** Trusted: an operator's partner, or (if switched on) in the public list with the same key. */
  async isTrusted(server: string): Promise<boolean> {
    if (server === this.identity.server) return false;
    if ((await this.partners()).includes(server)) return true;
    if (!this.opts.trustPublicList) return false;
    const entry = (await this.publicList()).find((e) => serverIdOf(e.url) === server);
    if (!entry) return false;
    const info = await this.infoOf(server).catch(() => null);
    return !!info && info.fingerprint === entry.fingerprint && fingerprintOf(info.publicKey) === entry.fingerprint;
  }

  /** Highest common protocol with another server (1 = stage 1 only). */
  async levelOf(server: string): Promise<number> {
    const info = await this.infoOf(server);
    return Math.min(FEDERATION_PROTOCOL_MAX, Number(info.protocolMax ?? info.protocol) || 1);
  }

  private crossCache: { servers: string[]; at: number } | null = null;

  /**
   * Trusted servers that speak protocol 2 (lobby, friends, search across servers).
   * Unreachable ones are left out; cached for a minute.
   */
  async crossPartners(): Promise<string[]> {
    if (this.crossCache && Date.now() - this.crossCache.at < 60_000) return this.crossCache.servers;
    const candidates = new Set(await this.partners());
    if (this.opts.trustPublicList) for (const e of await this.publicList()) candidates.add(serverIdOf(e.url));
    const out: string[] = [];
    for (const server of candidates) {
      if (server === this.identity.server) continue;
      const ok = (await this.isTrusted(server).catch(() => false)) && (await this.levelOf(server).catch(() => 1)) >= 2;
      if (ok) out.push(server);
    }
    this.crossCache = { servers: out.sort(), at: Date.now() };
    return this.crossCache.servers;
  }

  /** Forget cached partner data (after romme-admin changes or in tests). */
  forget(): void {
    this.crossCache = null;
    this.infos.clear();
  }

  private async keyOf(server: string): Promise<KeyObject> {
    if (!(await this.isTrusted(server))) throw new FederationError('not_trusted');
    return publicKeyObject((await this.infoOf(server)).publicKey);
  }

  /** Checks a pass from another server's player; returns it when valid. */
  async verifyPass(token: string, now = Date.now()): Promise<Pass> {
    const [body, sig] = token.split('.');
    let pass: Pass;
    try {
      pass = JSON.parse(Buffer.from(body!, 'base64url').toString()) as Pass;
    } catch {
      throw new FederationError('pass_invalid');
    }
    if (pass.v !== 1 || pass.aud !== this.identity.server || typeof pass.sub !== 'string' || typeof pass.iss !== 'string') {
      throw new FederationError('pass_invalid');
    }
    if (pass.exp < now || pass.iat > now + SKEW_MS || pass.exp - pass.iat > PASS_TTL_MS) throw new FederationError('pass_invalid');
    const key = await this.keyOf(pass.iss);
    if (!sig || !verify(null, Buffer.from(body!), key, Buffer.from(sig, 'base64url'))) throw new FederationError('pass_invalid');
    // Each pass only once.
    for (const [n, until] of this.seenNonces) if (until < now) this.seenNonces.delete(n);
    const nonceKey = `${pass.iss}|${pass.nonce}`;
    if (this.seenNonces.has(nonceKey)) throw new FederationError('pass_invalid');
    this.seenNonces.set(nonceKey, pass.exp);
    return pass;
  }

  // ---- HTTP Message Signatures (RFC 9421) with Content-Digest (RFC 9530) ----

  /** Headers for a signed POST to another server. */
  signRequest(method: string, url: string, body: string, now = Date.now()): Record<string, string> {
    const digest = `sha-256=:${createHash('sha256').update(body).digest('base64')}:`;
    const params = `("@method" "@target-uri" "content-digest");created=${Math.floor(now / 1000)};keyid="${this.identity.server}";alg="ed25519"`;
    const base = signatureBase(method, url, digest, params);
    const sig = sign(null, Buffer.from(base), this.identity.privateKey).toString('base64');
    return { 'content-type': 'application/json', 'content-digest': digest, 'signature-input': `sig1=${params}`, signature: `sig1=:${sig}:` };
  }

  /** Checks a signed request from another server; returns that server's id. */
  async verifyRequest(method: string, url: string, headers: Record<string, string | string[] | undefined>, body: string, now = Date.now()): Promise<string> {
    const h = (n: string) => {
      const v = headers[n];
      return Array.isArray(v) ? v[0] : v;
    };
    const digest = h('content-digest') ?? '';
    if (digest !== `sha-256=:${createHash('sha256').update(body).digest('base64')}:`) throw new FederationError('signature_invalid');
    const input = /^sig1=(\("@method" "@target-uri" "content-digest"\);created=(\d+);keyid="([^"]+)";alg="ed25519")$/.exec(h('signature-input') ?? '');
    const sig = /^sig1=:([A-Za-z0-9+/=]+):$/.exec(h('signature') ?? '');
    if (!input || !sig) throw new FederationError('signature_invalid');
    const created = Number(input[2]) * 1000;
    if (Math.abs(now - created) > SKEW_MS) throw new FederationError('signature_invalid');
    const server = input[3]!;
    const key = await this.keyOf(server);
    if (!verify(null, Buffer.from(signatureBase(method, url, digest, input[1]!)), key, Buffer.from(sig[1]!, 'base64'))) {
      throw new FederationError('signature_invalid');
    }
    return server;
  }

  /** A signed POST to another server. */
  async post(server: string, path: string, payload: unknown): Promise<Response> {
    const url = `https://${server}${path}`;
    const body = JSON.stringify(payload);
    return this.fetch(url, { method: 'POST', headers: this.signRequest('POST', url, body), body });
  }

  /** A signed POST that expects a JSON answer (or 204); throws on errors. */
  async call<T = unknown>(server: string, path: string, payload: unknown): Promise<T | null> {
    let res: Response;
    try {
      res = await this.post(server, path, payload);
    } catch {
      throw new FederationError('server_unreachable');
    }
    if (res.status === 204) return null;
    if (!res.ok) throw new FederationError(res.status === 401 ? 'signature_invalid' : 'server_unreachable');
    return (await res.json()) as T;
  }
}

/** RFC 9421 §2.5 signature base for our fixed set of components. */
function signatureBase(method: string, url: string, digest: string, params: string): string {
  return `"@method": ${method.toUpperCase()}\n"@target-uri": ${url}\n"content-digest": ${digest}\n"@signature-params": ${params}`;
}

/** "sub@server" → [sub, server]; plain ids → [id, null]. */
export function splitAccount(id: string): [string, string | null] {
  const at = id.lastIndexOf('@');
  return at > 0 ? [id.slice(0, at), id.slice(at + 1)] : [id, null];
}
