import { describe, expect, it } from 'vitest';
import { RANKS, SUITS, type Rank, type Suit } from '../cards';
import { guessKind, layoffOptions, meldOptions, buildMeld, type CardId } from './index';

const c = (rank: Rank, suit: Suit, deck = 0): CardId => deck * 52 + SUITS.indexOf(suit) * 13 + RANKS.indexOf(rank);
const J = (n = 0): CardId => 104 + n;
const rules = { limitedRunLength: false };
const ranks = (o: { faces: ({ rank: string; suit: string } | null)[] }) => o.faces.map((f) => f!.rank).join(' ');
const run = (...cards: CardId[]) => buildMeld('m', 'a', { kind: 'run', cards }, rules).meld;

describe('meldOptions: one button for runs and sets', () => {
  it('knows a run from a set by the cards', () => {
    const r = meldOptions([c('5', 'hearts'), c('6', 'hearts'), c('7', 'hearts')], rules);
    expect(r.map((o) => o.kind)).toEqual(['run']);
    const s = meldOptions([c('5', 'hearts'), c('5', 'clubs'), c('5', 'spades')], rules);
    expect(s.map((o) => o.kind)).toEqual(['set']);
  });

  it('finds nothing for invalid cards', () => {
    expect(meldOptions([c('5', 'hearts'), c('6', 'clubs'), c('7', 'hearts')], rules)).toEqual([]);
    expect(meldOptions([c('5', 'hearts'), c('5', 'hearts', 1), c('5', 'clubs')], rules)).toEqual([]);
    expect(meldOptions([c('5', 'hearts'), c('6', 'hearts')], rules)).toEqual([]);
  });

  it('a spare joker can go at either end of a run', () => {
    const o = meldOptions([c('5', 'hearts'), c('6', 'hearts'), c('7', 'hearts'), J()], rules);
    expect(o.map(ranks).sort()).toEqual(['4 5 6 7', '5 6 7 8']);
  });

  it('a joker in a gap has one place', () => {
    const o = meldOptions([c('5', 'hearts'), J(), c('7', 'hearts')], rules);
    expect(o.map(ranks)).toEqual(['5 6 7']);
  });

  it('the ace can lie low, high or round the corner', () => {
    const o = meldOptions([c('A', 'clubs'), c('2', 'clubs'), J()], rules);
    expect(o.map(ranks).sort()).toEqual(['A 2 3', 'K A 2']);
    expect(meldOptions([c('Q', 'clubs'), c('K', 'clubs'), c('A', 'clubs')], rules).map(ranks)).toEqual(['Q K A']);
    expect(meldOptions([c('A', 'clubs'), c('2', 'clubs'), c('3', 'clubs')], rules).map(ranks)).toEqual(['A 2 3']);
  });

  it('a 13 card run with the ace: low or high', () => {
    const all = RANKS.map((r) => c(r, 'spades'));
    expect(meldOptions(all, rules).map(ranks).sort()).toEqual(['2 3 4 5 6 7 8 9 10 J Q K A', 'A 2 3 4 5 6 7 8 9 10 J Q K'].sort());
  });

  it('two spare jokers never lie side by side: one at each end', () => {
    const o = meldOptions([c('5', 'hearts'), c('6', 'hearts'), c('7', 'hearts'), J(0), J(1)], rules);
    expect(o.map(ranks)).toEqual(['4 5 6 7 8']);
  });

  it('a joker in a set: which suit', () => {
    const o = meldOptions([c('8', 'clubs'), c('8', 'hearts'), J()], rules);
    expect(o.map((x) => x.kind)).toEqual(['set', 'set']);
    expect(o.map((x) => x.jokerSuits![J()]).sort()).toEqual(['diamonds', 'spades']);
    expect(meldOptions([c('8', 'clubs'), c('8', 'spades'), c('8', 'hearts'), J()], rules)).toHaveLength(1);
  });

  it('one real card with two jokers is a run (joker, card, joker)', () => {
    const o = meldOptions([c('9', 'hearts'), J(0), J(1)], rules);
    expect(o.map((x) => x.kind)).toEqual(['run']);
    expect(ranks(o[0]!)).toBe('8 9 10');
  });

  it('respects the 13 card limit (9.6)', () => {
    const cards = [...RANKS.map((r) => c(r, 'clubs')), J()];
    expect(meldOptions(cards, { limitedRunLength: true })).toEqual([]);
    expect(meldOptions(cards, rules).length).toBeGreaterThan(0);
  });

  it('guesses the kind for invalid cards', () => {
    expect(guessKind([c('5', 'hearts'), c('5', 'hearts', 1), J()])).toBe('set');
    expect(guessKind([c('5', 'hearts'), c('9', 'hearts'), J()])).toBe('run');
    expect(guessKind([J()])).toBe('run');
  });
});

describe('layoffOptions', () => {
  it('a joker on a run: before or after', () => {
    const meld = run(c('5', 'hearts'), c('6', 'hearts'), c('7', 'hearts'));
    const o = layoffOptions(meld, [J()], rules);
    expect(o.map((x) => !!x.atStart).sort()).toEqual([false, true]);
    expect(o.map((x) => x.faces[0]!.rank).sort()).toEqual(['4', '8']);
  });

  it('an ace has one end when only one fits', () => {
    const low = run(c('2', 'hearts'), c('3', 'hearts'), c('4', 'hearts'));
    expect(layoffOptions(low, [c('A', 'hearts')], rules).map((x) => !!x.atStart)).toEqual([true]);
    const high = run(c('J', 'hearts'), c('Q', 'hearts'), c('K', 'hearts'));
    expect(layoffOptions(high, [c('A', 'hearts')], rules).map((x) => !!x.atStart)).toEqual([false]);
    const middle = run(c('Q', 'hearts'), c('K', 'hearts'), c('A', 'hearts'));
    expect(layoffOptions(middle, [c('2', 'hearts')], rules).map((x) => !!x.atStart)).toEqual([false]);
  });

  it('several cards in the right order', () => {
    const meld = run(c('5', 'hearts'), c('6', 'hearts'), c('7', 'hearts'));
    const o = layoffOptions(meld, [c('9', 'hearts'), c('8', 'hearts')], rules);
    expect(o).toHaveLength(1);
    expect(o[0]!.cards).toEqual([c('8', 'hearts'), c('9', 'hearts')]);
    expect(layoffOptions(meld, [c('9', 'hearts')], rules)).toEqual([]);
  });

  it('a joker on a set: which suit', () => {
    const meld = buildMeld('s', 'a', { kind: 'set', cards: [c('8', 'clubs'), c('8', 'spades'), c('8', 'hearts')] }, rules).meld;
    expect(layoffOptions(meld, [J()], rules)).toHaveLength(1);
    const three = buildMeld('s', 'a', { kind: 'set', cards: [c('8', 'clubs'), c('8', 'spades'), J()], jokerSuits: { [J()]: 'diamonds' } }, rules).meld;
    const o = layoffOptions(three, [c('8', 'hearts')], rules);
    expect(o).toHaveLength(1);
    expect(layoffOptions(three, [J(1)], rules)).toEqual([]); // adjacent jokers
  });
});
