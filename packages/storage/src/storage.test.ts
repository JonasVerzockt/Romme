import { describe, expect, it } from 'vitest';
import { createGame } from '@romme/core';
import { createMemoryStore } from './index';

describe('memory store', () => {
  it('saves, lists newest first, and deletes games', async () => {
    const store = createMemoryStore();
    const players = [
      { id: 'a', name: 'A' },
      { id: 'b', name: 'B' },
    ];
    await store.saveGame(createGame({ id: 'old', now: '2026-01-01T00:00:00Z', players }));
    await store.saveGame(createGame({ id: 'new', now: '2026-02-01T00:00:00Z', players }));
    expect((await store.listGames()).map((g) => g.id)).toEqual(['new', 'old']);
    await store.deleteGame('old');
    expect((await store.listGames()).map((g) => g.id)).toEqual(['new']);
  });

  it('returns copies, not references', async () => {
    const store = createMemoryStore();
    const g = createGame({ id: 'x', now: '2026-01-01T00:00:00Z', players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] });
    await store.saveGame(g);
    const loaded = (await store.getGame('x'))!;
    loaded.players[0]!.name = 'changed';
    expect((await store.getGame('x'))!.players[0]!.name).toBe('A');
  });

  it('stores settings', async () => {
    const store = createMemoryStore();
    await store.saveSettings({ language: 'de' });
    expect(await store.getSettings()).toEqual({ language: 'de' });
  });
});

describe('play games', () => {
  it('keeps games played by the rulebook apart from score-keeper games', async () => {
    const store = createMemoryStore();
    const g = { id: 'p1', updatedAt: '2026-01-02' } as Parameters<typeof store.savePlay>[0];
    await store.savePlay(g);
    await store.savePlay({ ...g, id: 'p2', updatedAt: '2026-01-03' });
    expect((await store.listPlays()).map((p) => p.id)).toEqual(['p2', 'p1']);
    expect(await store.listGames()).toEqual([]);
    await store.deletePlay('p1');
    expect(await store.getPlay('p1')).toBeUndefined();
  });
});
