import { ApiError, type RommeClient } from '@romme/client';
import { createMemoryStore, type Store } from '@romme/storage';
import type { ScoreGame } from '@romme/core';
import type { SyncItem, SyncKeyInfo } from '@romme/api';
import { describe, expect, it } from 'vitest';
import { DeviceSync, SyncCrypto, deriveKeys, trackedStore, type SyncKind, type SyncStatus } from './sync';

/** The server's part, as in server/src/sync.ts (newest change wins, refuses other starts). */
function fakeServer() {
  let key: SyncKeyInfo | null = null;
  let seq = 0;
  const items = new Map<string, SyncItem & { seq: number }>();
  const seen: string[] = [];
  const check = (salt: string) => {
    if (!key) throw new ApiError('not_found', 404);
    if (key.salt !== salt) throw new ApiError('sync_reset', 409);
  };
  const client = {
    async syncKey() {
      if (!key) throw new ApiError('not_found', 404);
      return key;
    },
    async startSync(info: SyncKeyInfo) {
      if (key) throw new ApiError('sync_exists', 409);
      key = info;
    },
    async resetSync() {
      key = null;
      items.clear();
    },
    async syncPull(salt: string, since: number) {
      check(salt);
      const list = [...items.values()].filter((i) => i.seq > since).sort((a, b) => a.seq - b.seq);
      return { items: list, next: list.at(-1)?.seq ?? since, more: false };
    },
    async syncPush(body: { salt: string; items: SyncItem[] }) {
      check(body.salt);
      const out = { accepted: [] as string[], newer: [] as (SyncItem & { seq: number })[] };
      for (const it of body.items) {
        seen.push(it.data);
        const cur = items.get(it.id);
        if (cur && cur.modified >= it.modified) {
          if (cur.modified > it.modified || cur.data !== it.data) out.newer.push(cur);
          else out.accepted.push(it.id);
          continue;
        }
        items.set(it.id, { ...it, seq: ++seq });
        out.accepted.push(it.id);
      }
      return out;
    },
  } as unknown as RommeClient;
  return { client, seen, get key() { return key; } };
}

function device(server: ReturnType<typeof fakeServer>, clock: { t: number }) {
  const raw = createMemoryStore();
  const applied: SyncKind[] = [];
  let status: SyncStatus | null = null;
  const sync = new DeviceSync(
    {
      store: raw,
      client: () => server.client,
      account: () => ({ serverUrl: 'https://romme.example', accountId: 'anna-123' }),
      applied: (k) => void applied.push(...k),
      status: (s) => (status = s),
    },
    { iterations: 1000, now: () => clock.t },
  );
  const store: Store = trackedStore(raw, (n) => sync.changed(n));
  return { raw, store, sync, applied, status: () => status };
}

const game = (id: string, name: string, updatedAt = '2026-12-01T10:00:00.000Z'): ScoreGame =>
  ({ id, updatedAt, createdAt: updatedAt, players: [{ id: 'p1', name }] }) as unknown as ScoreGame;

describe('device sync (3.7.0)', () => {
  it('derives the same keys from the same passphrase and encrypts bound to the item', async () => {
    const a = await deriveKeys('Kartenspiel am Abend', 'c2FsdHNhbHRzYWx0c2FsdA', 1000);
    const b = await deriveKeys('Kartenspiel am Abend', 'c2FsdHNhbHRzYWx0c2FsdA', 1000);
    expect(a).toEqual(b);
    expect(await deriveKeys('anders', 'c2FsdHNhbHRzYWx0c2FsdA', 1000)).not.toEqual(a);
    const c = await SyncCrypto.from(a);
    const data = await c.encrypt('geheim', 'id-1');
    expect(await c.decrypt(data, 'id-1')).toBe('geheim');
    await expect(c.decrypt(data, 'id-2')).rejects.toThrow();
    expect(await c.itemId('game:x')).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('brings games and settings to the other device, both ways, encrypted', async () => {
    const server = fakeServer();
    const clock = { t: Date.parse('2026-12-03T10:00:00Z') };
    const a = device(server, clock);
    const b = device(server, clock);
    await a.raw.saveGame(game('g1', 'Anna'));
    await a.raw.saveSettings({ cardColors: 'four', serverUrl: 'https://romme.example' });

    await a.sync.enable('Kartenspiel am Abend');
    expect(server.key).not.toBeNull();
    // The server never sees names or content.
    expect(server.seen.join('')).not.toContain('Anna');

    await expect(b.sync.enable('falsche Passphrase')).rejects.toThrow('sync_passphrase');
    await b.raw.saveGame(game('g2', 'Bert'));
    await b.sync.enable('Kartenspiel am Abend');
    expect((await b.raw.listGames()).map((g) => g.id).sort()).toEqual(['g1', 'g2']);
    expect((await b.raw.getSettings()).cardColors).toBe('four');
    expect(b.applied).toContain('games');

    // B changes a game and deletes another; A gets both.
    clock.t += 60_000;
    await b.store.saveGame(game('g1', 'Anna B'));
    await b.store.deleteGame('g2');
    await b.sync.syncNow();
    await a.sync.syncNow();
    expect((await a.raw.listGames()).map((g) => [g.id, g.players[0]!.name])).toEqual([['g1', 'Anna B']]);

    // Device-only settings stay on the device.
    expect((await b.raw.getSettings()).serverUrl).toBeUndefined();
  });

  it('keeps the newest change when both devices changed the same item', async () => {
    const server = fakeServer();
    const clock = { t: 1_000_000 };
    const a = device(server, clock);
    const b = device(server, clock);
    await a.sync.enable('gemeinsam geheim');
    await b.sync.enable('gemeinsam geheim');
    await a.store.saveGame(game('g', 'alt'));
    await a.sync.syncNow();
    await b.sync.syncNow();

    // Both offline: A changes first, B later. B's change is newer and wins everywhere.
    clock.t += 1000;
    await a.store.saveGame(game('g', 'von A'));
    clock.t += 1000;
    await b.store.saveGame(game('g', 'von B'));
    await b.sync.syncNow();
    await a.sync.syncNow();
    await b.sync.syncNow();
    expect((await a.raw.getGame('g'))!.players[0]!.name).toBe('von B');
    expect((await b.raw.getGame('g'))!.players[0]!.name).toBe('von B');
  });

  it('turns itself off when the sync was started anew elsewhere', async () => {
    const server = fakeServer();
    const clock = { t: 5_000 };
    const a = device(server, clock);
    const b = device(server, clock);
    await a.sync.enable('erste passphrase');
    await b.sync.enable('erste passphrase');
    await a.sync.restart('zweite passphrase');
    await b.store.saveGame(game('x', 'X'));
    await b.sync.syncNow();
    expect(b.sync.on).toBe(false);
    expect(b.status()?.error).toBe('sync_reset');
    // With the new passphrase B joins again and uploads what it has.
    await b.sync.enable('zweite passphrase');
    await a.sync.syncNow();
    expect(await a.raw.getGame('x')).toBeDefined();
  });
});
