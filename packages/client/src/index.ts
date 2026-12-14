/**
 * API client of the app. Knows nothing about the UI or storage:
 * give it a server address (and a token once signed in).
 */
import {
  API_PREFIX,
  APP_VERSION_HEADER,
  InfoResponse,
  LoginResponse,
  MeResponse,
  RecoverResponse,
  RegisterResponse,
  ExportResponse,
  UploadGameResponse,
  RankingResponse,
  SyncKeyInfo,
  SyncPullResponse,
  SyncPushResponse,
  type SyncPushRequest,
  type GameSummaryInput,
  type ChangePasswordRequest,
  type DeleteAccountRequest,
  type LoginRequest,
  type RecoverRequest,
  type RegisterRequest,
  type UpdateMeRequest,
  type PushSubscriptionRequest,
} from '@romme/api';
import type { z } from 'zod';

/** Error codes from the server plus client-side ones. */
export type ClientErrorCode =
  | 'network'
  | 'invalid_server_url'
  | 'insecure_server_url'
  | 'unexpected_response'
  | string;

export class ApiError extends Error {
  constructor(
    readonly code: ClientErrorCode,
    readonly status = 0,
    readonly issues: string[] = [],
  ) {
    super(code);
  }
}

/**
 * Normalises a server address typed by the user, e.g.
 * "romme.example.de:7843" → "https://romme.example.de:7843".
 * Only HTTPS is accepted (plain HTTP only for localhost during development).
 */
export function normalizeServerUrl(input: string): string {
  let s = input.trim();
  if (!s) throw new ApiError('invalid_server_url');
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = `https://${s}`;
  let url: URL;
  try {
    url = new URL(s);
  } catch {
    throw new ApiError('invalid_server_url');
  }
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) {
    throw new ApiError('insecure_server_url');
  }
  if (url.username || url.password || url.search || url.hash) throw new ApiError('invalid_server_url');
  return `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, '')}`;
}

export interface ClientOptions {
  baseUrl: string;
  token?: string | null;
  fetch?: typeof fetch;
  timeoutMs?: number;
  /** Sent as APP_VERSION_HEADER so the server can refuse too old apps. */
  appVersion?: string;
}

export class RommeClient {
  readonly baseUrl: string;
  token: string | null;
  private readonly fetchFn: typeof fetch;
  private readonly timeoutMs: number;
  private readonly appVersion: string | null;

  constructor(opts: ClientOptions) {
    this.baseUrl = normalizeServerUrl(opts.baseUrl);
    this.token = opts.token ?? null;
    this.fetchFn = opts.fetch ?? globalThis.fetch.bind(globalThis);
    this.timeoutMs = opts.timeoutMs ?? 15_000;
    this.appVersion = opts.appVersion ?? null;
  }

  private async request<S extends z.ZodType>(
    method: string,
    path: string,
    schema: S | null,
    body?: unknown,
    auth = false,
  ): Promise<z.output<S>> {
    const headers: Record<string, string> = { accept: 'application/json' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (this.appVersion) headers[APP_VERSION_HEADER] = this.appVersion;
    if (auth) {
      if (!this.token) throw new ApiError('unauthorized', 401);
      headers.authorization = `Bearer ${this.token}`;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.timeoutMs);
    let res: Response;
    try {
      res = await this.fetchFn(`${this.baseUrl}${API_PREFIX}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: ctrl.signal,
      });
    } catch {
      throw new ApiError('network');
    } finally {
      clearTimeout(timer);
    }
    if (res.status === 204) return undefined as z.output<S>;
    let data: unknown = null;
    try {
      data = await res.json();
    } catch {
      // handled below
    }
    if (!res.ok) {
      const err = (data ?? {}) as { error?: string; issues?: string[] };
      throw new ApiError(err.error ?? `http_${res.status}`, res.status, err.issues ?? []);
    }
    if (!schema) return data as z.output<S>;
    const parsed = schema.safeParse(data);
    if (!parsed.success) throw new ApiError('unexpected_response', res.status);
    return parsed.data;
  }

  info() {
    return this.request('GET', '/info', InfoResponse);
  }
  register(body: RegisterRequest) {
    return this.request('POST', '/auth/register', RegisterResponse, body);
  }
  login(body: LoginRequest) {
    return this.request('POST', '/auth/login', LoginResponse, body);
  }
  recover(body: RecoverRequest) {
    return this.request('POST', '/auth/recover', RecoverResponse, body);
  }
  logout() {
    return this.request('POST', '/auth/logout', null, {}, true);
  }
  logoutAll() {
    return this.request('POST', '/auth/logout-all', null, {}, true);
  }
  me() {
    return this.request('GET', '/me', MeResponse, undefined, true);
  }
  updateMe(body: UpdateMeRequest) {
    return this.request('PATCH', '/me', MeResponse, body, true);
  }
  changePassword(body: ChangePasswordRequest) {
    return this.request('POST', '/me/password', null, body, true);
  }
  exportData() {
    return this.request('GET', '/me/export', ExportResponse, undefined, true);
  }
  deleteAccount(body: DeleteAccountRequest) {
    return this.request('DELETE', '/me', null, body, true);
  }
  /** Statistics: upload the summary of a finished game (once; repeats are ignored). */
  uploadGame(summary: GameSummaryInput) {
    return this.request('POST', '/games', UploadGameResponse, summary, true);
  }
  /** Joining (2.7), playing device: a new code for a player with an account. */
  createJoin() {
    return this.request('POST', '/joins', null, {}, true) as Promise<{ code: string; expiresAt: string }>;
  }
  /** Playing device: has someone redeemed the code? */
  joinStatus(code: string) {
    return this.request('GET', `/joins/${encodeURIComponent(code)}`, null, undefined, true) as Promise<
      { status: 'waiting' | 'expired' } | { status: 'joined'; accountId: string; displayName: string }
    >;
  }
  /** The other player's app: join with the code. */
  acceptJoin(code: string) {
    return this.request('POST', `/joins/${encodeURIComponent(code)}/accept`, null, {}, true) as Promise<{ hostName: string }>;
  }
  /** Counted games of the account (newest first). */
  myGames() {
    return this.request('GET', '/me/games', null, undefined, true) as Promise<
      { gameId: string; finishedAt: string; uploadedBy: string | null }[]
    >;
  }
  /** "Not my game": remove a game from one's own statistics. */
  removeMyGame(gameId: string) {
    return this.request('DELETE', `/me/games/${encodeURIComponent(gameId)}`, null, undefined, true);
  }
  /** Personal statistics and badges. `ruleSet`: 'all', 'standard', …; `opponents`: with or without computer opponents. */
  stats(period: 'all' | 'year' | '3months' = 'all', ruleSet = 'all', opponents: 'all' | 'humans' | 'bots' = 'all') {
    const q = new URLSearchParams({ period, ruleSet, opponents });
    return this.request('GET', `/me/stats?${q}`, null, undefined, true) as Promise<StatsResponse>;
  }
  /** A ranking list (phase 3.2); `season`: 'all' or e.g. '2026-Q4'. */
  rankings(list: 'standard' | 'robber' | 'house' = 'standard', season = 'all') {
    const q = new URLSearchParams({ list, season });
    return this.request('GET', `/rankings?${q}`, RankingResponse, undefined, true);
  }
  // ---- notifications (3.4) ----
  pushKey() {
    return this.request('GET', '/push/key', null) as Promise<{ publicKey: string }>;
  }
  /** Web Push, UnifiedPush or (4.5.2) a topic on the server's ntfy server. */
  savePush(sub: PushSubscriptionRequest) {
    return this.request('PUT', '/me/push', null, sub, true);
  }
  deletePush(endpoint: string) {
    return this.request('DELETE', '/me/push', null, { endpoint }, true);
  }
  notifySettings() {
    return this.request('GET', '/me/notify', null, undefined, true) as Promise<Record<string, boolean>>;
  }
  setNotifySettings(settings: Record<string, boolean>) {
    return this.request('PUT', '/me/notify', null, settings, true);
  }
  // ---- device sync (3.7.0) ----
  syncKey() {
    return this.request('GET', '/me/sync', SyncKeyInfo, undefined, true);
  }
  startSync(info: SyncKeyInfo) {
    return this.request('PUT', '/me/sync', null, info, true);
  }
  resetSync() {
    return this.request('DELETE', '/me/sync', null, undefined, true);
  }
  syncPull(salt: string, since: number) {
    const q = new URLSearchParams({ salt, since: String(since) });
    return this.request('GET', `/me/sync/items?${q}`, SyncPullResponse, undefined, true);
  }
  syncPush(body: SyncPushRequest) {
    return this.request('PUT', '/me/sync/items', SyncPushResponse, body, true);
  }
  // ---- following (3.4) ----
  follows() {
    return this.request('GET', '/me/follows', null, undefined, true) as Promise<import('@romme/api').FollowsResponse>;
  }
  follow(accountId: string) {
    return this.request('PUT', `/me/follows/${encodeURIComponent(accountId)}`, null, undefined, true);
  }
  unfollow(accountId: string) {
    return this.request('DELETE', `/me/follows/${encodeURIComponent(accountId)}`, null, undefined, true);
  }
  setHideOnline(hideOnline: boolean) {
    return this.request('PUT', '/me/presence', null, { hideOnline }, true);
  }
  // ---- crossplay (3.6) ----
  /** A short-lived pass for a trusted server (to sit at its tables). */
  crossplayPass(server: string) {
    return this.request('GET', `/crossplay/pass?server=${encodeURIComponent(server)}`, null, undefined, true) as Promise<{
      pass: string;
      url: string;
      server: string;
    }>;
  }
  /** The public server list (fetched by the server) and this server's own crossplay id. */
  servers() {
    return this.request('GET', '/servers', null) as Promise<{
      self: string | null;
      servers: { name: string; url: string; server: string; fingerprint: string; language?: string; region?: string; partner: boolean }[];
      /** Partner servers entered by the operator (3.6.0; missing on older servers). */
      partners?: { server: string; name: string | null }[];
    }>;
  }
  /** Blocked accounts (3.3): never at the same public table. */
  blocks() {
    return this.request('GET', '/me/blocks', null, undefined, true) as Promise<{ accountId: string; displayName: string; since: string }[]>;
  }
  block(accountId: string) {
    return this.request('PUT', `/me/blocks/${encodeURIComponent(accountId)}`, null, undefined, true);
  }
  unblock(accountId: string) {
    return this.request('DELETE', `/me/blocks/${encodeURIComponent(accountId)}`, null, undefined, true);
  }
  /** Show or hide oneself in the rankings (the rating still runs). */
  setRankingOptOut(optOut: boolean) {
    return this.request('PUT', '/me/ranking', null, { optOut }, true);
  }
  /** Show one's badges to others (rankings and profile) or keep them private. */
  setBadgesPublic(pub: boolean) {
    return this.request('PUT', '/me/badges', null, { public: pub }, true);
  }
  /** The reached badges of an account that shows them publicly (404 otherwise). */
  userBadges(accountId: string) {
    return this.request('GET', `/users/${encodeURIComponent(accountId)}/badges`, null, undefined, true) as Promise<
      import('@romme/api').PublicBadgesResponse
    >;
  }
}

/** Answer of GET /me/stats (computed with @romme/core). */
export interface StatsResponse {
  stats: Record<string, unknown> & { games: number };
  badges: { id: string; tiers: number[]; value: number; reached: number; later?: boolean }[];
  ruleSets: string[];
  names: Record<string, string>;
}
export { LiveConnection, liveUrl, type LiveServerMessage } from './live';
