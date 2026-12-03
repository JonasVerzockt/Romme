import { play } from '@romme/core';
import { describe, expect, it } from 'vitest';
import { meldSlots } from './meldSlots';

describe('free places in sets', () => {
  const r = { limitedRunLength: false };
  const find = (rank: string, suit: string) => {
    for (let id = 0; id < 110; id++) {
      const pc = play.cardOf(id);
      if (!pc.joker && pc.rank === rank && pc.suit === suit) return id;
    }
    throw new Error('no card');
  };
  const joker = () => {
    for (let id = 0; id < 110; id++) if (play.cardOf(id).joker) return id;
    throw new Error('no joker');
  };

  it('leaves the place of the missing suit, also when the joker lies outside', () => {
    const jk = joker();
    const meld = play.buildMeld('m', 'a', { kind: 'set', cards: [find('7', 'clubs'), find('7', 'spades'), jk], jokerSuits: { [jk]: 'diamonds' } }, r).meld;
    expect(meld.faces.map((f) => f?.suit)).toEqual(['clubs', 'spades', 'diamonds']);
    expect(meld.cards.length).toBe(3);
    const slots = meldSlots(meld);
    expect(slots.map((s) => ('free' in s ? `free:${s.free}` : s.card))).toEqual([find('7', 'clubs'), find('7', 'spades'), 'free:hearts', jk]);
  });

  it('full sets and runs stay as they are', () => {
    const run = play.buildMeld('r', 'a', { kind: 'run', cards: [find('5', 'hearts'), find('6', 'hearts'), find('7', 'hearts')] }, r).meld;
    expect(meldSlots(run).every((s) => 'card' in s)).toBe(true);
  });
});
