/**
 * Storage module. The UI only talks to the `Store` interface,
 * so the backend (IndexedDB now, server sync later) can be swapped.
 */
import type { ScoreGame } from '@romme/core';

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
}

export interface Store {
  listGames(): Promise<ScoreGame[]>;
  getGame(id: string): Promise<ScoreGame | undefined>;
  saveGame(game: ScoreGame): Promise<void>;
  deleteGame(id: string): Promise<void>;
  getSettings(): Promise<Settings>;
  saveSettings(settings: Settings): Promise<void>;
}

function byUpdatedDesc(a: ScoreGame, b: ScoreGame): number {
  return b.updatedAt.localeCompare(a.updatedAt);
}

const clone = <T>(v: T): T => structuredClone(v);

/** In-memory store, used for tests and as fallback when IndexedDB is unavailable. */
export function createMemoryStore(): Store {
  const games = new Map<string, ScoreGame>();
  let settings: Settings = {};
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
    async getSettings() {
      return { ...settings };
    },
    async saveSettings(s) {
      settings = { ...s };
    },
  };
}

const DB_NAME = 'romme';
const DB_VERSION = 1;
const GAMES = 'games';
const KV = 'kv';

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
    async getSettings() {
      return ((await promisify(tx(KV, 'readonly').get('settings'))) as Settings | undefined) ?? {};
    },
    async saveSettings(s) {
      await promisify(tx(KV, 'readwrite').put({ ...s }, 'settings'));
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
