import { describe, expect, it } from 'vitest';
import { FACES, FEATURE_COUNT, FEATURE_VERSION, features, mlp, OWN_FACES, SEEN_FACES, valueNet } from './valuenet';
import { newPlayGame } from './game';
import { seededRandom } from './random';

const game = () =>
  newPlayGame(
    {
      id: 'g',
      now: '2026-01-01T00:00:00Z',
      players: [0, 1, 2].map((i) => ({ id: 'p' + i, name: 'b', bot: 'hard' as const })),
      firstDealer: 0,
      options: {},
    },
    seededRandom(5),
  );

describe('expert level network (nightly)', () => {
  it('describes the table with a fixed number of features, own hand included', () => {
    const g = game();
    const x = features(g, 'p1');
    expect(x.length).toBe(FEATURE_COUNT);
    expect(x[0]).toBe(1); // first round
    const sum = (from: number) => x.slice(from, from + FACES).reduce((a, b) => a + b, 0);
    // 12 or 13 cards, each counted 0.5 (jokers 1/6)
    expect(sum(OWN_FACES)).toBeGreaterThan(2);
    // Nothing discarded or laid yet
    expect(sum(SEEN_FACES)).toBe(0);
    // Empty seats (only 3 players) stay zero.
    expect(x[22 + 3 * 10]).toBe(0);
  });

  it('counts the discard pile and the table as seen cards', () => {
    const g = game();
    const r = g.round!;
    const seen = { ...g, round: { ...r, discardPile: [0, 52], melds: [{ id: 'm', owner: 'p0', kind: 'run' as const, cards: [1, 2, 3, 104], faces: [] }] } };
    const x = features(seen, 'p1');
    expect(x[SEEN_FACES + 0]).toBe(1); // both ♣2
    expect(x[SEEN_FACES + 1]).toBe(0.5);
    expect(x[SEEN_FACES + 52]).toBeCloseTo(1 / 6);
  });

  it('computes a multilayer perceptron with ReLU between the layers', () => {
    const w1 = Array.from({ length: 2 }, (_, j) => Array.from({ length: FEATURE_COUNT }, (_, k) => (k === 0 ? (j ? -1 : 1) : 0)));
    const net = mlp({ featureVersion: FEATURE_VERSION, yScale: 100, layers: [{ w: w1, b: [0, 0] }, { w: [[2, 3]], b: [0.5] }] });
    const x = new Float32Array(FEATURE_COUNT);
    x[0] = 1;
    // hidden = relu([1, -1]) = [1, 0]; out = 2 + 0.5 = 2.5; × 100
    expect(net(x)).toBeCloseTo(250);
  });

  it('refuses weights for other features', () => {
    expect(() => valueNet({ featureVersion: FEATURE_VERSION + 1, yScale: 1, layers: [] })).toThrow();
  });
});
