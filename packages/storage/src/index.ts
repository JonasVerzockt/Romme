/**
 * Storage module. The UI only talks to the `Store` interface,
 * so the backend (IndexedDB now, server sync later) can be swapped.
 */
import type { play, ScoreGame } from '@romme/core';

type PlayGame = play.PlayGame;

/** A signed-in account on one server (only one at a time). */
export interface StoredAccount {
  serverUrl: string;
  accountId: string;
  displayName: string;
  /** 'owner' = verified operator of this server (from GET /me). */
  role?: 'user' | 'owner';
  token: string;
  expiresAt: string;
}

export interface Settings {
  language?: string;
  /** Server address chosen by the user, e.g. "https://romme.example.de:7843". */
  serverUrl?: string;
  account?: StoredAccount;
  /** Offer beta versions in the update check. */
  betaUpdates?: boolean;
  /** ISO time of the last automatic update check. */
  lastUpdateCheck?: string;
  /** Card faces: classic black/red or four colours (for colour-blind players). */
  cardColors?: 'classic' | 'four';
  /** Card design: the app's own, or the classic picture cards (Vector-Playing-Cards). */
  cardFaces?: 'own' | 'classic';
  /** Hide all quick messages in online games. */
  quickOff?: boolean;
  /** Vibrate on "your turn" and the turn-timer warning (default on). */
  alertVibrate?: boolean;
  /** Play a tone on "your turn" and the turn-timer warning (default on). */
  alertSound?: boolean;
  /** Waiting music in the lobby, search and waiting room (built-in track; default off). */
  musicWaiting?: boolean;
  /** Background music: all tracks, downloaded to the device (default off). */
  musicBackground?: boolean;
  /** Do not suggest landscape during games (3.4.0). */
  landscapeHintOff?: boolean;
  /** Push endpoint registered on the server (3.4), to remove it again. */
  pushEndpoint?: string | null;
  /** Topic on the server's ntfy server (4.5.2): ntfy URL + "/" + topic, to remove it again. */
  ntfyEndpoint?: string | null;
  /** Hand order when playing; 'custom' = dragged by the player (3.6.0). */
  handSort?: 'suit' | 'rank' | 'custom';
  /** Own hand orders per game, round and player (newest first, a few only). */
  handOrders?: { key: string; order: number[] }[];
}

/**
 * State of the device sync (3.7.0) on this device. Holds the key derived from the sync
 * passphrase: it stays on the device and is never synced.
 */
export interface SyncLocal {
  serverUrl: string;
  accountId: string;
  /** Salt of the passphrase on the server (tells when the sync was started anew). */
  salt: string;
  /** Raw AES-GCM key and HMAC key, base64. */
  encKey: string;
  macKey: string;
  /** Last change number seen from the server. */
  since: number;
  /** Time of the current local state per item (ms). */
  modified: Record<string, number>;
  /** Items changed here and not yet uploaded. */
  dirty: string[];
  /** ISO time of the last successful sync. */
  lastSync?: string;
}

export interface Store {
  listGames(): Promise<ScoreGame[]>;
  getGame(id: string): Promise<ScoreGame | undefined>;
  saveGame(game: ScoreGame): Promise<void>;
  deleteGame(id: string): Promise<void>;
  /** Games played by the rulebook (phase 2), kept apart from score-keeper games. */
  listPlays(): Promise<PlayGame[]>;
  getPlay(id: string): Promise<PlayGame | undefined>;
  savePlay(game: PlayGame): Promise<void>;
  deletePlay(id: string): Promise<void>;
  getSettings(): Promise<Settings>;
  saveSettings(settings: Settings): Promise<void>;
  /** Device sync state (3.7.0); undefined = sync off on this device. */
  getSync(): Promise<SyncLocal | undefined>;
  saveSync(state: SyncLocal | undefined): Promise<void>;
}

function byUpdatedDesc(a: { updatedAt: string }, b: { updatedAt: string }): number {
  return b.updatedAt.localeCompare(a.updatedAt);
}

const clone = <T>(v: T): T => structuredClone(v);

/** In-memory store, used for tests and as fallback when IndexedDB is unavailable. */
export function createMemoryStore(): Store {
  const games = new Map<string, ScoreGame>();
  const plays = new Map<string, PlayGame>();
  let settings: Settings = {};
  let sync: SyncLocal | undefined;
  return {
    async listGames() {
      return [...games.values()].map(clone).sort(byUpdatedDesc);
    },
    async getGame(id) {
      const g = games.get(id);
      return g && clone(g);
    },
    async saveGame(game) {
      games.set(game.id, clone(game));
    },
    async deleteGame(id) {
      games.delete(id);
    },
    async listPlays() {
      return [...plays.values()].map(clone).sort(byUpdatedDesc);
    },
    async getPlay(id) {
      const g = plays.get(id);
      return g && clone(g);
    },
    async savePlay(game) {
      plays.set(game.id, clone(game));
    },
    async deletePlay(id) {
      plays.delete(id);
    },
    async getSettings() {
      return { ...settings };
    },
    async saveSettings(s) {
      settings = { ...s };
    },
    async getSync() {
      return sync && clone(sync);
    },
    async saveSync(s) {
      sync = s && clone(s);
    },
  };
}

const DB_NAME = 'romme';
const DB_VERSION = 2;
const GAMES = 'games';
const KV = 'kv';
const PLAYS = 'plays';

function promisify<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function openDb(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = factory.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(GAMES)) db.createObjectStore(GAMES, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(KV)) db.createObjectStore(KV);
      // Version 2: games played by the rulebook.
      if (!db.objectStoreNames.contains(PLAYS)) db.createObjectStore(PLAYS, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** IndexedDB store: data stays on the device. */
export async function createIndexedDbStore(factory: IDBFactory = indexedDB): Promise<Store> {
  const db = await openDb(factory);
  const tx = (name: string, mode: IDBTransactionMode) => db.transaction(name, mode).objectStore(name);
  return {
    async listGames() {
      const all = (await promisify(tx(GAMES, 'readonly').getAll())) as ScoreGame[];
      return all.sort(byUpdatedDesc);
    },
    async getGame(id) {
      return (await promisify(tx(GAMES, 'readonly').get(id))) as ScoreGame | undefined;
    },
    async saveGame(game) {
      await promisify(tx(GAMES, 'readwrite').put(clone(game)));
    },
    async deleteGame(id) {
      await promisify(tx(GAMES, 'readwrite').delete(id));
    },
    async listPlays() {
      const all = (await promisify(tx(PLAYS, 'readonly').getAll())) as PlayGame[];
      return all.sort(byUpdatedDesc);
    },
    async getPlay(id) {
      return (await promisify(tx(PLAYS, 'readonly').get(id))) as PlayGame | undefined;
    },
    async savePlay(game) {
      await promisify(tx(PLAYS, 'readwrite').put(clone(game)));
    },
    async deletePlay(id) {
      await promisify(tx(PLAYS, 'readwrite').delete(id));
    },
    async getSettings() {
      return ((await promisify(tx(KV, 'readonly').get('settings'))) as Settings | undefined) ?? {};
    },
    async saveSettings(s) {
      await promisify(tx(KV, 'readwrite').put({ ...s }, 'settings'));
    },
    async getSync() {
      return (await promisify(tx(KV, 'readonly').get('sync'))) as SyncLocal | undefined;
    },
    async saveSync(s) {
      if (s) await promisify(tx(KV, 'readwrite').put(clone(s), 'sync'));
      else await promisify(tx(KV, 'readwrite').delete('sync'));
    },
  };
}

/** Uses IndexedDB when available, otherwise memory (data is then lost on reload). */
export async function createDefaultStore(): Promise<{ store: Store; persistent: boolean }> {
  try {
    if (typeof indexedDB !== 'undefined') {
      return { store: await createIndexedDbStore(indexedDB), persistent: true };
    }
  } catch {
    // fall through
  }
  return { store: createMemoryStore(), persistent: false };
}
