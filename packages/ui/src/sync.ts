/**
 * Device sync (3.7.0): score-keeper games, rulebook games and settings on all devices of an
 * account, end-to-end encrypted. The key comes from a sync passphrase (PBKDF2-SHA256) and stays
 * on the devices; the server only sees opaque items (keyed-hash id, time, ciphertext).
 * It runs in the background: after each change, at start-up, when the app comes back to the
 * front and every minute while it is open. For each item the newest change wins; deleting is a
 * change too.
 */
import { MAX_SYNC_BATCH, SYNC_ITERATIONS, type SyncItem, type SyncKeyInfo } from '@romme/api';
import { ApiError, type RommeClient } from '@romme/client';
import type { Settings, Store, SyncLocal } from '@romme/storage';

/** Settings that follow the account to every device (the rest belongs to the device). */
export const SYNCED_SETTINGS = [
  'language',
  'cardColors',
  'cardFaces',
  'quickOff',
  'alertVibrate',
  'alertSound',
  'musicWaiting',
  'landscapeHintOff',
  'handSort',
  'betaUpdates',
] as const satisfies readonly (keyof Settings)[];

export const SYNC_PASSPHRASE_MIN = 8;
const CHECK_TEXT = 'romme-sync-v1';
/** Upload in parts of about this many characters. */
const PUSH_CHARS = 2_000_000;
const CHANGE_DELAY_MS = 2_000;
const INTERVAL_MS = 60_000;

export type SyncKind = 'games' | 'plays' | 'settings';
export interface SyncStatus {
  on: boolean;
  busy: boolean;
  /** Error key of the last attempt (null: fine). */
  error: string | null;
  lastSync: string | null;
}

export interface SyncHost {
  /** The device's store, without the change tracking. */
  store: Store;
  /** API client of the signed-in account, or null when signed out. */
  client(): RommeClient | null;
  account(): { serverUrl: string; accountId: string } | null;
  /** Items from another device were taken over. */
  applied(kinds: Set<SyncKind>): void | Promise<void>;
  status(s: SyncStatus): void;
}

// ---------------------------------------------------------------------------
// Encryption (Web Crypto: PBKDF2-SHA256, AES-256-GCM, HMAC-SHA256)
// ---------------------------------------------------------------------------

const enc = new TextEncoder();
const dec = new TextDecoder();

export function toB64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromB64(text: string): Uint8Array {
  const s = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
const toB64Url = (bytes: Uint8Array) => toB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** 64 bytes from the passphrase: the first half is the AES key, the second the HMAC key. */
export async function deriveKeys(passphrase: string, salt: string, iterations: number): Promise<{ encKey: string; macKey: string }> {
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(salt) as BufferSource, iterations }, base, 512),
  );
  return { encKey: toB64(bits.slice(0, 32)), macKey: toB64(bits.slice(32)) };
}

export class SyncCrypto {
  private constructor(
    private readonly aes: CryptoKey,
    private readonly mac: CryptoKey,
  ) {}

  static async from(keys: { encKey: string; macKey: string }): Promise<SyncCrypto> {
    const aes = await crypto.subtle.importKey('raw', fromB64(keys.encKey) as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt']);
    const mac = await crypto.subtle.importKey('raw', fromB64(keys.macKey) as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return new SyncCrypto(aes, mac);
  }

  /** Ciphertext bound to `context` (an item cannot be moved to another id). */
  async encrypt(text: string, context: string): Promise<string> {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(
      await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(context) }, this.aes, enc.encode(text)),
    );
    const out = new Uint8Array(iv.length + ct.length);
    out.set(iv);
    out.set(ct, iv.length);
    return toB64(out);
  }

  /** Throws when the key is wrong or the data was changed. */
  async decrypt(data: string, context: string): Promise<string> {
    const raw = fromB64(data);
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: raw.slice(0, 12), additionalData: enc.encode(context) },
      this.aes,
      raw.slice(12) as BufferSource,
    );
    return dec.decode(plain);
  }

  /** The id the server sees for an item name ("game:…"). */
  async itemId(name: string): Promise<string> {
    return toB64Url(new Uint8Array(await crypto.subtle.sign('HMAC', this.mac, enc.encode(name))));
  }
}

// ---------------------------------------------------------------------------
// The sync itself
// ---------------------------------------------------------------------------

/** The synced part of the settings. */
export function syncedSettings(s: Settings): Partial<Settings> {
  const out: Record<string, unknown> = {};
  for (const k of SYNCED_SETTINGS) if (s[k] !== undefined) out[k] = s[k];
  return out as Partial<Settings>;
}

/**
 * The store the app uses: every change is told to the sync first (so that an item arriving from
 * another device at the same moment cannot overwrite it).
 */
export function trackedStore(inner: Store, changed: (name: string) => void): Store {
  return {
    ...inner,
    listGames: () => inner.listGames(),
    getGame: (id) => inner.getGame(id),
    async saveGame(game) {
      changed(`game:${game.id}`);
      await inner.saveGame(game);
    },
    async deleteGame(id) {
      changed(`game:${id}`);
      await inner.deleteGame(id);
    },
    listPlays: () => inner.listPlays(),
    getPlay: (id) => inner.getPlay(id),
    async savePlay(game) {
      changed(`play:${game.id}`);
      await inner.savePlay(game);
    },
    async deletePlay(id) {
      changed(`play:${id}`);
      await inner.deletePlay(id);
    },
    getSettings: () => inner.getSettings(),
    async saveSettings(next) {
      const before = JSON.stringify(syncedSettings(await inner.getSettings()));
      if (JSON.stringify(syncedSettings(next)) !== before) changed('settings');
      await inner.saveSettings(next);
    },
    getSync: () => inner.getSync(),
    saveSync: (s) => inner.saveSync(s),
  };
}

export class SyncError extends Error {}

export class DeviceSync {
  private state: SyncLocal | undefined;
  private crypto: SyncCrypto | null = null;
  private running: Promise<void> | null = null;
  private again = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private interval: ReturnType<typeof setInterval> | null = null;
  private saving: Promise<void> = Promise.resolve();
  private status: SyncStatus = { on: false, busy: false, error: null, lastSync: null };
  private readonly iterations: number;
  private readonly now: () => number;

  constructor(
    private readonly host: SyncHost,
    opts: { iterations?: number; now?: () => number } = {},
  ) {
    this.iterations = opts.iterations ?? SYNC_ITERATIONS;
    this.now = opts.now ?? Date.now;
  }

  get on(): boolean {
    return !!this.state;
  }

  /** Loads the state of this device; the sync stays off for another account. */
  async load(): Promise<void> {
    const s = await this.host.store.getSync();
    const acc = this.host.account();
    if (s && (!acc || acc.serverUrl !== s.serverUrl || acc.accountId !== s.accountId)) {
      await this.host.store.saveSync(undefined);
      this.state = undefined;
    } else if (s) {
      this.state = s;
      this.crypto = await SyncCrypto.from(s);
    }
    this.report({ on: this.on, lastSync: this.state?.lastSync ?? null });
  }

  /**
   * Turns the sync on with the passphrase: the first device starts it, every further device
   * must enter the same passphrase. Throws SyncError('sync_passphrase') when it is wrong.
   */
  async enable(passphrase: string): Promise<void> {
    const client = this.host.client();
    if (!client) throw new SyncError('sync_signed_out');
    let info: SyncKeyInfo | null = null;
    try {
      info = await client.syncKey();
    } catch (err) {
      if (!(err instanceof ApiError && err.code === 'not_found')) throw err;
    }
    if (!info) {
      try {
        return await this.create(client, passphrase);
      } catch (err) {
        // Another device started it at the same moment: join that one.
        if (!(err instanceof ApiError && err.code === 'sync_exists')) throw err;
        info = await client.syncKey();
      }
    }
    const keys = await deriveKeys(passphrase, info.salt, info.iterations);
    const c = await SyncCrypto.from(keys);
    try {
      if ((await c.decrypt(info.check, 'check')) !== CHECK_TEXT) throw new Error();
    } catch {
      throw new SyncError('sync_passphrase');
    }
    await this.begin(info.salt, keys, c, false);
  }

  /** Passphrase forgotten: removes everything on the server and starts anew from this device. */
  async restart(passphrase: string): Promise<void> {
    const client = this.host.client();
    if (!client) throw new SyncError('sync_signed_out');
    await client.resetSync();
    await this.create(client, passphrase);
  }

  /** Off on this device (the data here and on the server stays). */
  async disable(): Promise<void> {
    this.stopBackground();
    this.state = undefined;
    this.crypto = null;
    await this.persist();
    this.report({ on: false, busy: false, error: null, lastSync: null });
  }

  /** An item was changed on this device. */
  changed(name: string): void {
    const s = this.state;
    if (!s) return;
    s.modified[name] = Math.max(this.now(), (s.modified[name] ?? 0) + 1);
    if (!s.dirty.includes(name)) s.dirty.push(name);
    void this.persist();
    this.schedule(CHANGE_DELAY_MS);
  }

  /** Syncs now (one run at a time; a request during a run starts another one afterwards). */
  syncNow(): Promise<void> {
    if (!this.state) return Promise.resolve();
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = this.run().finally(() => {
      this.running = null;
      if (this.again) {
        this.again = false;
        void this.syncNow();
      }
    });
    return this.running;
  }

  /** Background: every minute while the app is in front, and when it comes back. */
  startBackground(): void {
    if (this.interval || typeof document === 'undefined') return;
    this.interval = setInterval(() => {
      if (document.visibilityState === 'visible') void this.syncNow();
    }, INTERVAL_MS);
    document.addEventListener('visibilitychange', this.onVisible);
    globalThis.addEventListener?.('online', this.onVisible);
    void this.syncNow();
  }

  stopBackground(): void {
    if (this.interval) clearInterval(this.interval);
    this.interval = null;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisible);
    globalThis.removeEventListener?.('online', this.onVisible);
  }

  private onVisible = () => {
    if (typeof document === 'undefined' || document.visibilityState === 'visible') void this.syncNow();
  };

  private schedule(ms: number) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.syncNow();
    }, ms);
  }

  private async create(client: RommeClient, passphrase: string) {
    const salt = toB64Url(crypto.getRandomValues(new Uint8Array(16)));
    const keys = await deriveKeys(passphrase, salt, this.iterations);
    const c = await SyncCrypto.from(keys);
    await client.startSync({ salt, iterations: this.iterations, check: await c.encrypt(CHECK_TEXT, 'check') });
    await this.begin(salt, keys, c, true);
  }

  /**
   * Starts on this device: everything here is offered, the newer side wins per item. The
   * settings of the device that started the sync count as current; a device joining later takes
   * the settings already there.
   */
  private async begin(salt: string, keys: { encKey: string; macKey: string }, c: SyncCrypto, first: boolean) {
    const acc = this.host.account();
    if (!acc) throw new SyncError('sync_signed_out');
    const store = this.host.store;
    const modified: Record<string, number> = { settings: first ? this.now() : 1 };
    for (const g of await store.listGames()) modified[`game:${g.id}`] = Date.parse(g.updatedAt) || 1;
    for (const p of await store.listPlays()) modified[`play:${p.id}`] = Date.parse(p.updatedAt) || 1;
    this.state = { serverUrl: acc.serverUrl, accountId: acc.accountId, salt, ...keys, since: 0, modified, dirty: Object.keys(modified) };
    this.crypto = c;
    await this.persist();
    this.report({ on: true, error: null });
    await this.syncNow();
    this.startBackground();
  }

  private persist(): Promise<void> {
    const snapshot = this.state && structuredClone(this.state);
    this.saving = this.saving.then(() => this.host.store.saveSync(snapshot)).catch(() => {});
    return this.saving;
  }

  private report(patch: Partial<SyncStatus>) {
    this.status = { ...this.status, ...patch };
    this.host.status(this.status);
  }

  private async run(): Promise<void> {
    const client = this.host.client();
    const acc = this.host.account();
    const s = this.state;
    if (!s || !this.crypto) return;
    if (!client || !acc || acc.serverUrl !== s.serverUrl || acc.accountId !== s.accountId) return;
    this.report({ busy: true });
    try {
      const kinds = new Set<SyncKind>();
      // First take what the other devices changed, then upload the own changes.
      for (;;) {
        const page = await client.syncPull(s.salt, s.since);
        for (const item of page.items) await this.take(item, kinds);
        s.since = page.next;
        if (!page.more) break;
      }
      await this.push(client, s, kinds);
      s.lastSync = new Date(this.now()).toISOString();
      await this.persist();
      if (kinds.size) await this.host.applied(kinds);
      this.report({ busy: false, error: null, lastSync: s.lastSync });
    } catch (err) {
      const code = err instanceof ApiError ? err.code : err instanceof SyncError ? err.message : 'unknown';
      if (code === 'sync_reset' || code === 'not_found') {
        // Started anew (or removed) from another device: the passphrase must be entered again.
        await this.disable();
        this.report({ error: 'sync_reset' });
        return;
      }
      this.report({ busy: false, error: code === 'network' ? 'network' : code });
    }
  }

  private async push(client: RommeClient, s: SyncLocal, kinds: Set<SyncKind>) {
    const c = this.crypto!;
    let pending = [...s.dirty];
    while (pending.length) {
      const batch: SyncItem[] = [];
      const sent = new Map<string, { name: string; modified: number }>();
      let chars = 0;
      while (pending.length && batch.length < MAX_SYNC_BATCH) {
        const name = pending[0]!;
        const value = await this.read(name);
        const id = await c.itemId(name);
        const modified = s.modified[name] ?? this.now();
        const data = await c.encrypt(JSON.stringify({ k: name, v: value ?? null }), id);
        if (batch.length && chars + data.length > PUSH_CHARS) break;
        pending.shift();
        chars += data.length;
        batch.push({ id, modified, deleted: value === undefined, data });
        sent.set(id, { name, modified });
      }
      const answer = await client.syncPush({ salt: s.salt, items: batch });
      for (const id of answer.accepted) {
        const it = sent.get(id);
        // Changed again meanwhile: stays to be uploaded.
        if (it && s.modified[it.name] === it.modified) s.dirty = s.dirty.filter((n) => n !== it.name);
      }
      for (const item of answer.newer) await this.take(item, kinds);
    }
  }

  private async read(name: string): Promise<unknown> {
    const store = this.host.store;
    if (name === 'settings') return syncedSettings(await store.getSettings());
    if (name.startsWith('game:')) return store.getGame(name.slice(5));
    if (name.startsWith('play:')) return store.getPlay(name.slice(5));
    return undefined;
  }

  /** Takes an item from the server if it is newer than the state here. */
  private async take(item: SyncItem, kinds: Set<SyncKind>) {
    const s = this.state!;
    const c = this.crypto!;
    let payload: { k?: unknown; v?: unknown };
    try {
      payload = JSON.parse(await c.decrypt(item.data, item.id)) as { k?: unknown; v?: unknown };
    } catch {
      return; // not readable with this key (should not happen): skip
    }
    const name = payload.k;
    if (typeof name !== 'string' || (await c.itemId(name)) !== item.id) return;
    if ((s.modified[name] ?? 0) >= item.modified) return; // the state here is as new or newer
    const value = item.deleted ? undefined : payload.v;
    const store = this.host.store;
    if (name === 'settings') {
      if (!value || typeof value !== 'object') return;
      const current = await store.getSettings();
      const next: Settings = { ...current };
      for (const k of SYNCED_SETTINGS) delete next[k];
      Object.assign(next, syncedSettings(value as Settings));
      await store.saveSettings(next);
      kinds.add('settings');
    } else if (name.startsWith('game:') || name.startsWith('play:')) {
      const id = name.slice(5);
      const isGame = name.startsWith('game:');
      if (value === undefined) {
        await (isGame ? store.deleteGame(id) : store.deletePlay(id));
      } else {
        if (!value || typeof value !== 'object' || (value as { id?: unknown }).id !== id) return;
        if (isGame) await store.saveGame(value as never);
        else await store.savePlay(value as never);
      }
      kinds.add(isGame ? 'games' : 'plays');
    } else {
      return;
    }
    s.modified[name] = item.modified;
    s.dirty = s.dirty.filter((n) => n !== name);
  }
}
