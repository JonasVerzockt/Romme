import { describe, expect, it } from 'vitest';
import {
  addResult,
  cardValue,
  createGame,
  customRound,
  dealerIndex,
  isFinished,
  markPlayerLeft,
  playerCountInfo,
  playerRoundScore,
  ranking,
  standardRounds,
  starterIndex,
  sumCards,
  TOTAL_CARDS,
  totals,
  undoPlayerLeft,
  updateResult,
  validateResult,
  type RoundResult,
  type ScoreGame,
} from './index';

const NOW = '2026-11-28T12:00:00.000Z';

function game(n = 3, extra: Partial<Parameters<typeof createGame>[0]> = {}): ScoreGame {
  return createGame({
    id: 'g1',
    now: NOW,
    players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` })),
    ...extra,
  });
}

function result(winnerId: string, points: Record<string, number>, instantHand = false): RoundResult {
  const entries: RoundResult['entries'] = {};
  for (const [id, p] of Object.entries(points)) entries[id] = { points: p };
  return { winnerId, instantHand, entries };
}

describe('cards', () => {
  it('has 110 cards in total', () => {
    expect(TOTAL_CARDS).toBe(110);
  });

  it('values cards as in the rulebook', () => {
    expect(cardValue('2')).toBe(2);
    expect(cardValue('10')).toBe(10);
    expect(cardValue('J')).toBe(10);
    expect(cardValue('Q')).toBe(10);
    expect(cardValue('K')).toBe(10);
    expect(cardValue('A')).toBe(11);
    expect(cardValue('JOKER')).toBe(50);
  });

  it('sums remaining cards', () => {
    expect(sumCards({ '5': 2, K: 1, A: 1, JOKER: 1 })).toBe(10 + 10 + 11 + 50);
    expect(sumCards({})).toBe(0);
    expect(() => sumCards({ '2': -1 })).toThrow();
  });
});

describe('player count', () => {
  it('recommends 2–6 and reports the draw pile', () => {
    expect(playerCountInfo(6)).toMatchObject({ allowed: true, recommended: true, drawPileLeft: 37 });
    expect(playerCountInfo(7)).toMatchObject({ allowed: true, recommended: false, drawPileLeft: 25 });
    expect(playerCountInfo(8)).toMatchObject({ allowed: true, recommended: false, drawPileLeft: 13 });
    expect(playerCountInfo(9).allowed).toBe(false);
    expect(playerCountInfo(1).allowed).toBe(false);
  });

  it('rejects invalid games', () => {
    expect(() => game(1)).toThrow();
    expect(() => game(9)).toThrow();
  });
});

describe('rounds', () => {
  it('has the 8 standard rounds with hand last', () => {
    const r = standardRounds();
    expect(r).toHaveLength(8);
    expect(r.map((x) => x.contract)).toEqual([
      'run3', 'set3', 'run3set3', 'run4', 'set4', 'run4set4', 'run7', 'hand',
    ]);
    expect(r.filter((x) => x.isHand)).toHaveLength(1);
  });
});

describe('dealer and starter', () => {
  it('rotates clockwise from the first dealer', () => {
    const g = game(4, { firstDealer: 2 });
    expect([0, 1, 2, 3, 4].map((r) => dealerIndex(g, r))).toEqual([2, 3, 0, 1, 2]);
    expect(starterIndex(g, 0)).toBe(3);
    expect(starterIndex(g, 1)).toBe(0);
  });

  it('skips players who left', () => {
    let g = game(4, { firstDealer: 0 });
    g = addResult(g, result('p0', { p0: 0, p1: 5, p2: 5, p3: 5 }), NOW);
    g = markPlayerLeft(g, 'p2', NOW);
    // round 0 dealer p0, round 1 dealer p1, round 2 would be p2 -> skipped -> p3
    expect(dealerIndex(g, 0)).toBe(0);
    expect(dealerIndex(g, 1)).toBe(1);
    expect(starterIndex(g, 1)).toBe(3);
    expect(dealerIndex(g, 2)).toBe(3);
  });
});

describe('scoring', () => {
  it('gives the winner 0 and others their card sum', () => {
    let g = game(3);
    g = addResult(g, result('p0', { p0: 99, p1: 12, p2: 40 }), NOW);
    expect(playerRoundScore(g, 0, 'p0')).toBe(0);
    expect(totals(g)).toEqual({ p0: 0, p1: 12, p2: 40 });
  });

  it('doubles other players on instant hand only when the option is on', () => {
    let off = game(3);
    off = addResult(off, result('p0', { p0: 0, p1: 10, p2: 20 }, true), NOW);
    expect(totals(off)).toEqual({ p0: 0, p1: 10, p2: 20 });

    let on = game(3, { options: { instantHandBonus: true } });
    on = addResult(on, result('p0', { p0: 0, p1: 10, p2: 20 }, true), NOW);
    expect(totals(on)).toEqual({ p0: 0, p1: 20, p2: 40 });
  });

  it('never doubles in the hand round', () => {
    let g = game(2, { options: { instantHandBonus: true }, rounds: [customRound('Hand', true)] });
    g = addResult(g, result('p0', { p0: 0, p1: 10 }, true), NOW);
    expect(totals(g).p1).toBe(10);
  });

  it('adds penalty points, also for the winner', () => {
    let g = game(2, { options: { falseChallengePenalty: 5 } });
    g = addResult(
      g,
      { winnerId: 'p0', instantHand: false, entries: { p0: { points: 0, penalty: 5 }, p1: { points: 7, penalty: 5 } } },
      NOW,
    );
    expect(totals(g)).toEqual({ p0: 5, p1: 12 });
  });

  it('ranks with shared places on ties', () => {
    let g = game(4);
    g = addResult(g, result('p0', { p0: 0, p1: 10, p2: 10, p3: 30 }), NOW);
    const places = ranking(g).map((r) => [r.player.id, r.place]);
    expect(places).toEqual([['p0', 1], ['p1', 2], ['p2', 2], ['p3', 4]]);
  });

  it('can correct a past round', () => {
    let g = game(2);
    g = addResult(g, result('p0', { p0: 0, p1: 10 }), NOW);
    g = updateResult(g, 0, result('p1', { p0: 15, p1: 0 }), NOW);
    expect(totals(g)).toEqual({ p0: 15, p1: 0 });
  });
});

describe('validation', () => {
  it('rejects missing entries, negative points and card mismatches', () => {
    const g = game(3);
    expect(validateResult(g, 0, result('p0', { p0: 0, p1: 5 }))).toContain('missingEntry');
    expect(validateResult(g, 0, result('p0', { p0: 0, p1: -1, p2: 3 }))).toContain('invalidPoints');
    expect(validateResult(g, 0, result('px', { p0: 0, p1: 1, p2: 3 }))).toContain('winnerNotActive');
    const mismatch: RoundResult = {
      winnerId: 'p0',
      instantHand: false,
      entries: { p0: { points: 0 }, p1: { points: 5, cards: { K: 1 } }, p2: { points: 0 } },
    };
    expect(validateResult(g, 0, mismatch)).toContain('cardsMismatch');
  });

  it('ignores the winner points', () => {
    let g = game(2);
    g = addResult(g, result('p0', { p0: 77, p1: 3 }), NOW);
    expect(g.results[0]!.entries.p0!.points).toBe(0);
  });
});

describe('player left (score keeper)', () => {
  it('removes the player from later rounds and from the ranking, without penalty', () => {
    let g = game(3);
    g = addResult(g, result('p0', { p0: 0, p1: 10, p2: 20 }), NOW);
    g = markPlayerLeft(g, 'p2', NOW);
    g = addResult(g, result('p1', { p0: 5, p1: 0 }), NOW);
    expect(ranking(g).map((r) => r.player.id)).toEqual(['p0', 'p1']);
    expect(totals(g).p2).toBe(20);
  });

  it('can be undone before the next round', () => {
    let g = game(3);
    g = markPlayerLeft(g, 'p2', NOW);
    g = undoPlayerLeft(g, 'p2', NOW);
    expect(g.players[2]!.leftInRound).toBeUndefined();
  });

  it('ends the game when fewer than 2 players remain', () => {
    let g = game(2);
    g = markPlayerLeft(g, 'p1', NOW);
    expect(isFinished(g)).toBe(true);
  });

  it('finishes after the last round', () => {
    let g = game(2, { rounds: [customRound('A'), customRound('B')] });
    g = addResult(g, result('p0', { p0: 0, p1: 1 }), NOW);
    expect(isFinished(g)).toBe(false);
    g = addResult(g, result('p0', { p0: 0, p1: 1 }), NOW);
    expect(isFinished(g)).toBe(true);
    expect(() => addResult(g, result('p0', { p0: 0, p1: 1 }), NOW)).toThrow();
  });
});
