import { describe, expect, it } from 'vitest';
import { play } from '@romme/core';
import { decideBot } from './botThink';

describe('decideBot (4.2.0)', () => {
  it('decides a legal draw and turn, also without a web worker', async () => {
    const rng = play.seededRandom(7);
    let g = play.newPlayGame(
      { id: 't', now: '2026-12-06T10:00:00.000Z', players: [{ id: 'a', name: 'A', bot: 'hard' }, { id: 'b', name: 'B', bot: 'medium' }], firstDealer: 0, options: {} },
      rng,
    );
    // The dealer's neighbour starts with an extra card and plays at once (no draw).
    let p = g.players[g.round!.current]!;
    const first = await decideBot(g, p.id, 50);
    expect('turn' in first).toBe(true);
    if (!('turn' in first)) return;
    expect(play.checkTurn(g, p.id, first.turn)).toEqual([]);
    g = play.playTurn(g, p.id, first.turn);
    p = g.players[g.round!.current]!;
    const d = await decideBot(g, p.id, 50);
    expect('draw' in d).toBe(true);
    if (!('draw' in d)) return;
    g = play.draw(g, p.id, d.draw, rng);
    const t = await decideBot(g, p.id, 50);
    expect('turn' in t).toBe(true);
    if ('turn' in t) expect(play.checkTurn(g, p.id, t.turn)).toEqual([]);
  });
});
