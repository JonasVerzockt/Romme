import { describe, expect, it } from 'vitest';
import { cardsInJokerCombinations, meldOptions } from './index';

const R = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const h = (r: string) => 13 + R.indexOf(r); // one suit
const J = 104;
const rules = { limitedRunLength: false };

describe('runs round the corner (K-A-2)', () => {
  it.each([
    [['2', '3', 'K', 'A'], ['K', 'A', '2', '3']],
    [['A', '3', 'K', '2'], ['K', 'A', '2', '3']],
    [['A', 'Q', 'K'], ['Q', 'K', 'A']],
    [['3', 'A', '2'], ['A', '2', '3']],
  ])('%j is laid as %j', (sel, want) => {
    const o = meldOptions(sel.map(h), rules);
    expect(o.map((x) => x.cards)).toContainEqual(want.map(h));
  });
  it('K, joker, 2, 3 is laid with the joker as ace', () => {
    const o = meldOptions([h('2'), J, h('3'), h('K')], rules);
    expect(o.map((x) => x.cards)).toContainEqual([h('K'), J, h('2'), h('3')]);
  });
});

describe('practice hint: combinations with a joker', () => {
  it('marks the cards and the joker', () => {
    const s = cardsInJokerCombinations([h('5'), h('7'), J, 40], rules);
    expect([...s].sort()).toEqual([h('5'), h('7'), J].sort());
  });
  it('is empty without a joker', () => {
    expect(cardsInJokerCombinations([h('5'), h('7')], rules).size).toBe(0);
  });
});
