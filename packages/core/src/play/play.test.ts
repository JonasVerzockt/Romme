import { describe, expect, it } from 'vitest';
import { RANKS, SUITS, type Rank, type Suit } from '../cards';
import { standardRounds } from '../rounds';
import {
  CARD_COUNT,
  cardOf,
  challenge,
  checkRun,
  checkSet,
  checkTurn,
  CONTRACT_REQUIREMENTS,
  draw,
  finishRound,
  fulfils,
  layOff,
  newPlayGame,
  playStandings,
  playTurn,
  RuleViolationError,
  secureRandom,
  seededRandom,
  shuffle,
  sortHand,
  swapJoker,
  TurnError,
  buildMeld,
  arrangeRun,
  computeBadges,
  computeStats,
  newBadges,
  ruleSetKey,
  summarizeGame,
  canLayAllButOne,
  cardsInCombinations,
  contractStatus,
  discardTip,
  firstLapBlocksComeOut,
  layoffTargets,
  autoTurn,
  discardWeight,
  leaveGame,
  jokerSuitChoices,
  type CardId,
  type PlayGame,
  type TurnInput,
} from './index';

/** Card id: deck 0 or 1. */
const c = (rank: Rank, suit: Suit, deck = 0): CardId => deck * 52 + SUITS.indexOf(suit) * 13 + RANKS.indexOf(rank);
const J = (n = 0): CardId => 104 + n;
const rules = { limitedRunLength: false };
const rng = seededRandom(42);

const players = [
  { id: 'a', name: 'Anna' },
  { id: 'b', name: 'Ben' },
  { id: 'c', name: 'Cem' },
];

/** A fresh game with hands and piles replaced for a scenario. Anna (seat 0) starts. */
function setup(
  hands: Record<string, CardId[]>,
  opts: { drawPile?: CardId[]; discard?: CardId[]; round?: number; options?: Parameters<typeof newPlayGame>[0]['options'] } = {},
): PlayGame {
  let g = newPlayGame({ id: 'g', now: 't', players, firstDealer: 2, options: opts.options }, seededRandom(1));
  if (opts.round) g = { ...g, results: Array.from({ length: opts.round }, () => ({ winnerId: null, instantHand: false, points: {}, cardsLeft: {}, events: [] })) };
  const index = opts.round ?? 0;
  const dealer = players.length - 1;
  const used = new Set(Object.values(hands).flat().concat(opts.discard ?? []));
  const drawPile = opts.drawPile ?? Array.from({ length: CARD_COUNT }, (_, i) => i).filter((i) => !used.has(i));
  return {
    ...g,
    round: {
      ...g.round!,
      index,
      dealer,
      current: 0,
      hands: { a: [], b: [], c: [], ...hands },
      drawPile,
      discardPile: opts.discard ?? [],
      phase: 'play',
    },
  };
}

/** Skips the others' turns: each draws from the pile and discards that card. */
function passTurns(g: PlayGame, count: number): PlayGame {
  for (let i = 0; i < count; i++) {
    const p = g.players[g.round!.current]!.id;
    if (g.round!.phase === 'draw') g = draw(g, p, 'pile', rng);
    const card = g.round!.hands[p]!.at(-1)!;
    g = playTurn(g, p, { actions: [], discard: card });
  }
  return g;
}

describe('cards and shuffling', () => {
  it('has 110 distinct cards: 2 decks and 6 jokers', () => {
    const faces = new Set(Array.from({ length: CARD_COUNT }, (_, i) => i).map((i) => JSON.stringify(cardOf(i))));
    expect(faces.size).toBe(110);
    expect(cardOf(c('A', 'hearts', 1))).toMatchObject({ suit: 'hearts', rank: 'A', joker: false });
    expect(cardOf(J(5)).joker).toBe(true);
  });

  it('shuffles to a permutation, reproducibly with a seed', () => {
    const deck = Array.from({ length: CARD_COUNT }, (_, i) => i);
    const s = shuffle(deck, secureRandom);
    expect([...s].sort((x, y) => x - y)).toEqual(deck);
    expect(shuffle(deck, seededRandom(7))).toEqual(shuffle(deck, seededRandom(7)));
    expect(shuffle(deck, seededRandom(7))).not.toEqual(deck);
  });

  it('sorts a hand by suit order ♣ ♠ ♥ ♦, jokers last', () => {
    expect(sortHand([J(), c('2', 'diamonds'), c('K', 'clubs'), c('3', 'clubs')])).toEqual([
      c('3', 'clubs'),
      c('K', 'clubs'),
      c('2', 'diamonds'),
      J(),
    ]);
  });
});

describe('runs (6.1)', () => {
  it('accepts runs with ace low, high and over the corner', () => {
    expect(checkRun([c('A', 'hearts'), c('2', 'hearts'), c('3', 'hearts')], rules).ok).toBe(true);
    expect(checkRun([c('Q', 'hearts'), c('K', 'hearts'), c('A', 'hearts')], rules).ok).toBe(true);
    expect(checkRun([c('K', 'hearts'), c('A', 'hearts'), c('2', 'hearts')], rules).ok).toBe(true);
  });

  it('allows runs longer than 13 unless option 9.6 is on', () => {
    const long = [...RANKS, '2', '3'].map((r, i) => c(r as Rank, 'spades', i >= 13 ? 1 : 0));
    expect(checkRun(long, rules).ok).toBe(true);
    expect(checkRun(long, { limitedRunLength: true }).problems).toContain('too_long');
  });

  it('refuses gaps, mixed suits, short runs and adjacent jokers', () => {
    expect(checkRun([c('4', 'clubs'), c('5', 'clubs'), c('7', 'clubs')], rules).problems).toContain('not_in_sequence');
    expect(checkRun([c('4', 'clubs'), c('5', 'hearts'), c('6', 'clubs')], rules).problems).toContain('mixed_suits');
    expect(checkRun([c('4', 'clubs'), c('5', 'clubs')], rules).problems).toContain('too_short');
    expect(checkRun([c('4', 'clubs'), J(0), J(1), c('7', 'clubs')], rules).problems).toContain('adjacent_jokers');
  });

  it('a joker at the edge stands for exactly the card at that edge', () => {
    const r = checkRun([J(), c('5', 'hearts'), c('6', 'hearts'), c('7', 'hearts')], rules);
    expect(r.ok).toBe(true);
    expect(r.faces[0]).toEqual({ suit: 'hearts', rank: '4' });
    expect(checkRun([c('5', 'hearts'), J(), c('7', 'hearts'), J(1)], rules).faces.map((f) => f?.rank)).toEqual(['5', '6', '7', '8']);
  });
});

describe('sets (6.2) and jokers (6.3)', () => {
  it('needs one rank and every suit at most once (also with two decks)', () => {
    expect(checkSet([c('8', 'clubs'), c('8', 'hearts'), c('8', 'spades')]).ok).toBe(true);
    expect(checkSet([c('8', 'clubs'), c('8', 'clubs', 1), c('8', 'spades')]).problems).toContain('duplicate_suit');
    expect(checkSet([c('8', 'clubs'), c('9', 'hearts'), c('8', 'spades')]).problems).toContain('mixed_ranks');
  });

  it('allows 1 joker in a set of 3 and 2 in a set of 4, never adjacent', () => {
    expect(checkSet([c('8', 'clubs'), c('8', 'hearts'), J()]).ok).toBe(true);
    expect(checkSet([c('8', 'clubs'), J(0), J(1)]).problems).toContain('too_many_jokers');
    // ♣ J ♥ J: jokers as ♠ and ♦ are not adjacent.
    expect(checkSet([c('8', 'clubs'), c('8', 'hearts'), J(0), J(1)]).ok).toBe(true);
    // ♣ ♠ + two jokers must be ♥ ♦: adjacent → invalid.
    expect(checkSet([c('8', 'clubs'), c('8', 'spades'), J(0), J(1)]).problems).toContain('adjacent_jokers');
  });

  it('a joker stands for the suit the player chose, in suit order on the table', () => {
    const s = checkSet([c('8', 'diamonds'), J(), c('8', 'clubs')], { [J()]: 'hearts' });
    expect(s.ok).toBe(true);
    expect(s.ordered).toEqual([c('8', 'clubs'), J(), c('8', 'diamonds')]);
    expect(s.faces[1]).toEqual({ suit: 'hearts', rank: '8' });
  });

  it('a set of 3 laid off to 4 keeps the joker limit for 4', () => {
    // ♣ ♠ J(♥): a second joker could only be ♦, right next to the first → invalid.
    const { meld } = buildMeld('m1', 'a', { kind: 'set', cards: [c('8', 'clubs'), c('8', 'spades'), J()], jokerSuits: { [J()]: 'hearts' } }, rules);
    expect(layOff(meld, { meldId: 'm1', cards: [c('8', 'diamonds')] }, rules).check.ok).toBe(true);
    expect(layOff(meld, { meldId: 'm1', cards: [J(1)] }, rules).check.problems).toContain('adjacent_jokers');
    expect(layOff(meld, { meldId: 'm1', cards: [c('8', 'hearts')] }, rules).check.problems).toContain('duplicate_suit');
    // ♣ J(♠) ♥ + joker as ♦: 2 jokers in a set of 4, not adjacent → valid.
    const other = buildMeld('m2', 'a', { kind: 'set', cards: [c('8', 'clubs'), c('8', 'hearts'), J()], jokerSuits: { [J()]: 'spades' } }, rules).meld;
    expect(layOff(other, { meldId: 'm2', cards: [J(1)] }, rules).check.ok).toBe(true);
  });

  it('lays off at both ends of a run; table jokers keep their card', () => {
    const { meld } = buildMeld('m1', 'a', { kind: 'run', cards: [c('5', 'hearts'), J(), c('7', 'hearts')] }, rules);
    const after = layOff(meld, { meldId: 'm1', cards: [c('3', 'hearts'), c('4', 'hearts')], atStart: true }, rules);
    expect(after.check.ok).toBe(true);
    expect(after.meld.faces[3]).toEqual({ suit: 'hearts', rank: '6' });
    expect(layOff(meld, { meldId: 'm1', cards: [J(1)] }, rules).check.ok).toBe(true);
  });

  it('swaps a joker only for exactly the card it stands for (either deck)', () => {
    const { meld } = buildMeld('m1', 'a', { kind: 'run', cards: [c('5', 'hearts'), J(), c('7', 'hearts')] }, rules);
    expect(swapJoker(meld, { meldId: 'm1', joker: J(), card: c('6', 'hearts', 1) }).ok).toBe(true);
    expect(swapJoker(meld, { meldId: 'm1', joker: J(), card: c('6', 'clubs') }).ok).toBe(false);
  });
});

describe('round contracts (3)', () => {
  const run = (n: number) => buildMeld('r', 'a', { kind: 'run', cards: RANKS.slice(0, n).map((r) => c(r, 'clubs')) }, rules).meld;
  const set = (n: number) => buildMeld('s', 'a', { kind: 'set', cards: SUITS.slice(0, n).map((s) => c('9', s)) }, rules).meld;

  it('assigns melds to the requirements; longer is fine unless option 9.5', () => {
    expect(fulfils(CONTRACT_REQUIREMENTS.run3set3!, [run(3), set(3)], false)).toBe(true);
    expect(fulfils(CONTRACT_REQUIREMENTS.run3set3!, [run(5)], false)).toBe(false);
    expect(fulfils(CONTRACT_REQUIREMENTS.run4!, [run(5)], false)).toBe(true);
    expect(fulfils(CONTRACT_REQUIREMENTS.run4!, [run(5)], true)).toBe(false);
    expect(fulfils(CONTRACT_REQUIREMENTS.set3!, [set(4)], false)).toBe(true);
    expect(fulfils(CONTRACT_REQUIREMENTS.run7!, [run(6)], false)).toBe(false);
  });
});

describe('dealing (2)', () => {
  it('gives 12 cards each, 13 to the player left of the dealer, who starts by discarding', () => {
    const g = newPlayGame({ id: 'g', now: 't', players, firstDealer: 0 }, seededRandom(3));
    const r = g.round!;
    expect(r.hands.b).toHaveLength(13);
    expect(r.hands.a).toHaveLength(12);
    expect(r.hands.c).toHaveLength(12);
    expect(r.drawPile).toHaveLength(110 - 37);
    expect(r.current).toBe(1);
    expect(r.phase).toBe('play');
    const all = [...r.drawPile, ...Object.values(r.hands).flat()];
    expect(new Set(all).size).toBe(110);
  });

  it('refuses invalid setups and custom rounds (not playable yet)', () => {
    expect(() => newPlayGame({ id: 'g', now: 't', players: players.slice(0, 1), firstDealer: 0 }, rng)).toThrow(TurnError);
    expect(() => newPlayGame({ id: 'g', now: 't', players, firstDealer: 3 }, rng)).toThrow(TurnError);
    expect(() =>
      newPlayGame({ id: 'g', now: 't', players, firstDealer: 0, rounds: [{ contract: null, customName: 'X', isHand: false }] }, rng),
    ).toThrow('rounds_not_playable');
  });
});

describe('turns, coming out and challenges', () => {
  const runCards = [c('5', 'hearts'), c('6', 'hearts'), c('7', 'hearts')];
  const filler = (n: number, suit: Suit = 'clubs') => RANKS.slice(0, n).map((r) => c(r, suit, 1));

  it('forbids coming out in the first lap; a challenge takes the turn back, keeping the draw', () => {
    let g = setup({ a: [...runCards, ...filler(10)], b: filler(12, 'spades'), c: filler(12, 'diamonds') });
    const turn: TurnInput = { actions: [{ type: 'meld', meld: { kind: 'run', cards: runCards } }], discard: filler(1)[0]! };
    expect(checkTurn(g, 'a', turn).map((v) => v.code)).toEqual(['first_lap']);
    expect(firstLapBlocksComeOut(g, g.round!, 'a')).toBe(true);
    const before = g.round!.hands.a;
    g = playTurn(g, 'a', turn);
    expect(g.round!.melds).toHaveLength(1);
    const { game, result } = challenge(g, 'b');
    expect(result).toEqual({ wrong: true, violations: [{ code: 'first_lap' }] });
    expect(game.round!.hands.a).toEqual(before);
    expect(game.round!.melds).toHaveLength(0);
    expect(game.round!.current).toBe(0);
    expect(game.round!.phase).toBe('play');
    expect(game.round!.log.at(-1)).toMatchObject({ type: 'wrong_move', player: 'a', challenger: 'b' });
  });

  it('option 9.12 (and 9.11c in the hand round) allow coming out in the first lap', () => {
    const g = setup({ a: [...runCards, ...filler(10)] }, { options: { allowFirstLapComeOut: true } });
    expect(checkTurn(g, 'a', { actions: [{ type: 'meld', meld: { kind: 'run', cards: runCards } }], discard: filler(1)[0]! })).toEqual([]);
    const twelve = [...RANKS.slice(0, 6).map((r) => c(r, 'hearts')), ...RANKS.slice(6, 12).map((r) => c(r, 'clubs'))];
    const lay: TurnInput = {
      actions: [twelve.slice(0, 6), twelve.slice(6)].map((cards) => ({ type: 'meld' as const, meld: { kind: 'run' as const, cards } })),
      discard: c('2', 'diamonds'),
    };
    const hand = (o = {}) => setup({ a: [...twelve, c('2', 'diamonds')] }, { round: 7, options: o });
    expect(checkTurn(hand(), 'a', lay).map((v) => v.code)).toEqual(['first_lap']);
    expect(checkTurn(hand({ round8FirstLapComeOut: true }), 'a', lay)).toEqual([]);
  });

  it('a false challenge is logged, with penalty only under option 9.10', () => {
    let g = setup({ a: filler(13), b: filler(12, 'spades'), c: filler(12, 'diamonds') }, { options: { falseChallengePenalty: 5 } });
    g = playTurn(g, 'a', { actions: [], discard: filler(1)[0]! });
    const r = challenge(g, 'c');
    expect(r.result.wrong).toBe(false);
    expect(r.game.round!.penalties.c).toBe(5);
    expect(() => challenge(r.game, 'b')).toThrow('nothing_to_challenge');
    // After the next draw nobody can challenge any more.
    const drawn = draw(r.game, 'b', 'pile', rng);
    expect(() => challenge(drawn, 'c')).toThrow('nothing_to_challenge');
  });

  it('option 9.9 refuses wrong turns right away', () => {
    const g = setup({ a: [...runCards, ...filler(10)] }, { options: { autoValidation: true } });
    expect(() => playTurn(g, 'a', { actions: [{ type: 'meld', meld: { kind: 'run', cards: runCards } }], discard: filler(1)[0]! })).toThrow(
      RuleViolationError,
    );
  });

  it('comes out in the second lap, lays further melds and lays off later', () => {
    const extra = [c('9', 'spades'), c('9', 'hearts'), c('9', 'diamonds')];
    let g = setup({ a: [...runCards, ...extra, c('8', 'hearts'), ...filler(6)], b: filler(12, 'spades'), c: filler(12, 'diamonds') });
    g = passTurns(g, 3); // a discards, b and c draw and discard
    g = draw(g, 'a', 'pile', rng);
    const turn: TurnInput = {
      actions: [
        { type: 'meld', meld: { kind: 'run', cards: runCards } },
        { type: 'meld', meld: { kind: 'set', cards: extra } },
      ],
      discard: filler(2)[1]!,
    };
    expect(checkTurn(g, 'a', turn)).toEqual([]);
    g = playTurn(g, 'a', turn);
    expect(g.round!.cameOut.a).toBe(true);
    g = passTurns(g, 2);
    g = draw(g, 'a', 'pile', rng);
    const lay: TurnInput = { actions: [{ type: 'layoff', layoff: { meldId: 'm1', cards: [c('8', 'hearts')] } }], discard: filler(3)[2]! };
    expect(checkTurn(g, 'a', lay)).toEqual([]);
  });

  it('cannot lay off before coming out; may not discard the card just taken from the discard pile', () => {
    let g = setup({ a: filler(13), b: [c('2', 'hearts'), ...filler(11, 'spades')], c: filler(12, 'diamonds') });
    g = passTurns(g, 1);
    g = draw(g, 'b', 'discard', rng);
    const top = g.round!.hands.b!.at(-1)!;
    expect(checkTurn(g, 'b', { actions: [], discard: top }).map((v) => v.code)).toEqual(['discard_drawn_card']);
  });

  it('remembers the card just drawn (pile or discard) until the turn ends', () => {
    let g = setup({ a: filler(13), b: filler(12, 'spades'), c: filler(12, 'diamonds') });
    expect(g.round!.lastDrawn ?? null).toBeNull();
    g = passTurns(g, 1);
    g = draw(g, 'b', 'pile', rng);
    const drawn = g.round!.hands.b!.at(-1)!;
    expect(g.round!.lastDrawn).toBe(drawn);
    g = playTurn(g, 'b', { actions: [], discard: drawn });
    expect(g.round!.lastDrawn).toBeNull();
    g = draw(g, 'c', 'discard', rng);
    expect(g.round!.lastDrawn).toBe(drawn);
  });

  it('going out ends the round; scoring counts the cards left (joker 50, ace 11)', () => {
    let g = setup({
      a: [...runCards, c('2', 'clubs')],
      b: [J(), c('A', 'spades')],
      c: [c('K', 'diamonds'), c('3', 'diamonds')],
    });
    g = { ...g, round: { ...g.round!, turns: { a: 1, b: 1, c: 1 } } };
    g = playTurn(g, 'a', { actions: [{ type: 'meld', meld: { kind: 'run', cards: runCards } }], discard: c('2', 'clubs') });
    expect(g.round!.phase).toBe('over');
    expect(g.round!.winner).toBe('a');
    expect(g.round!.instantHand).toBe(true);
    g = finishRound(g, rng);
    expect(g.results[0]!.points).toEqual({ a: 0, b: 61, c: 13 });
    expect(g.round!.index).toBe(1);
    expect(g.round!.dealer).toBe(0); // dealer moves clockwise
  });

  it('instant-hand bonus (9.2) doubles the others; 9.11a doubles the hand round', () => {
    const base = { a: [...runCards, c('2', 'clubs')], b: [c('A', 'spades')], c: [c('3', 'diamonds')] };
    let g = setup(base, { options: { instantHandBonus: true } });
    g = { ...g, round: { ...g.round!, turns: { a: 1, b: 1, c: 1 } } };
    g = playTurn(g, 'a', { actions: [{ type: 'meld', meld: { kind: 'run', cards: runCards } }], discard: c('2', 'clubs') });
    expect(finishRound(g, rng).results[0]!.points).toEqual({ a: 0, b: 22, c: 6 });

    const twelve = [...RANKS.slice(0, 4).map((r) => c(r, 'hearts')), ...RANKS.slice(4, 8).map((r) => c(r, 'clubs')), ...RANKS.slice(8, 12).map((r) => c(r, 'spades'))];
    let h = setup({ a: [...twelve, c('2', 'diamonds')], b: [c('A', 'spades', 1)], c: [c('3', 'diamonds')] }, { round: 7, options: { round8DoublePoints: true } });
    h = { ...h, round: { ...h.round!, turns: { a: 1, b: 1, c: 1 } } };
    const melds = [twelve.slice(0, 4), twelve.slice(4, 8), twelve.slice(8, 12)].map((cards) => ({ type: 'meld' as const, meld: { kind: 'run' as const, cards } }));
    expect(checkTurn(h, 'a', { actions: melds.slice(0, 2), discard: c('2', 'diamonds') }).map((v) => v.code)).toContain('hand_not_all_laid');
    h = playTurn(h, 'a', { actions: melds, discard: c('2', 'diamonds') });
    expect(h.round!.instantHand).toBe(false); // never in the hand round
    const done = finishRound(h, rng);
    expect(done.results.at(-1)!.points).toEqual({ a: 0, b: 22, c: 6 });
    expect(done.finished).toBe(true);
    expect(playStandings(done).map((s) => s.playerId)).toEqual(['a', 'c', 'b']);
  });

  it('reshuffles the discard pile except its top card; the 6th empty pile ends the round without a winner', () => {
    let g = setup(
      { a: filler(13), b: filler(12, 'spades'), c: filler(12, 'diamonds') },
      { drawPile: [c('4', 'hearts')], discard: [c('9', 'hearts'), c('10', 'hearts'), c('J', 'hearts')] },
    );
    g = playTurn(g, 'a', { actions: [], discard: filler(1)[0]! });
    g = draw(g, 'b', 'pile', rng);
    expect(g.round!.pileEmptied).toBe(1);
    expect(g.round!.discardPile).toEqual([filler(1)[0]]);
    expect(g.round!.drawPile).toHaveLength(3);
    g = { ...g, round: { ...g.round!, pileEmptied: 5, drawPile: [c('Q', 'hearts')] } };
    g = playTurn(g, 'b', { actions: [], discard: g.round!.hands.b!.at(-1)! });
    g = draw(g, 'c', 'pile', rng);
    expect(g.round!.endAfterTurn).toBe(true);
    g = playTurn(g, 'c', { actions: [], discard: g.round!.hands.c!.at(-1)! });
    expect(g.round!.phase).toBe('over');
    expect(g.round!.winner).toBeNull();
    const pts = finishRound(g, rng).results[0]!.points;
    expect(pts.a).toBeGreaterThan(0);
    expect(pts.b).toBeGreaterThan(0);
  });

  it('options 9.8 and 9.11b restrict taking from the discard pile', () => {
    let g = setup({ a: [J(), ...filler(12)], b: filler(12, 'spades'), c: filler(12, 'diamonds') }, { options: { noJokerDiscard: true } });
    expect(checkTurn(g, 'a', { actions: [], discard: J() }).map((v) => v.code)).toContain('joker_discard');
    g = playTurn(g, 'a', { actions: [], discard: J() });
    expect(() => draw(g, 'b', 'discard', rng)).toThrow('joker_pickup_not_allowed');
    let h = setup({ a: filler(13), b: filler(12, 'spades'), c: filler(12, 'diamonds') }, { round: 7, options: { round8NoDiscardDraw: true } });
    h = playTurn(h, 'a', { actions: [], discard: filler(1)[0]! });
    expect(() => draw(h, 'b', 'discard', rng)).toThrow('discard_draw_not_allowed');
  });

  it('swaps a joker after coming out; option 9.4 requires melding it in the same turn', () => {
    const own = [c('5', 'hearts'), J(), c('7', 'hearts')];
    const base = (options = {}) => {
      let g = setup({ a: [...own, c('6', 'hearts', 1), c('9', 'clubs'), c('10', 'clubs'), c('J', 'clubs'), c('2', 'spades')] }, { options });
      g = { ...g, round: { ...g.round!, turns: { a: 1, b: 1, c: 1 } } };
      return g;
    };
    const turn = (meldJoker: boolean): TurnInput => ({
      actions: [
        { type: 'meld', meld: { kind: 'run', cards: own } },
        { type: 'swap', swap: { meldId: 'm1', joker: J(), card: c('6', 'hearts', 1) } },
        ...(meldJoker ? [{ type: 'meld' as const, meld: { kind: 'run' as const, cards: [c('9', 'clubs'), c('10', 'clubs'), J()] } }] : []),
      ],
      discard: c('2', 'spades'),
    });
    expect(checkTurn(base(), 'a', turn(false))).toEqual([]);
    expect(checkTurn(base({ swappedJokerMustBeMelded: true }), 'a', turn(false)).map((v) => v.code)).toEqual(['joker_not_melded']);
    expect(checkTurn(base({ swappedJokerMustBeMelded: true }), 'a', turn(true))).toEqual([]);
    // Without coming out, a swap alone is not allowed.
    const g = setup({ a: [c('6', 'hearts', 1), c('2', 'spades'), c('3', 'spades')], b: [...own] });
    const withMeld = { ...g, round: { ...g.round!, turns: { a: 1, b: 1, c: 1 }, melds: [buildMeld('m1', 'b', { kind: 'run', cards: own }, rules).meld] } };
    expect(checkTurn(withMeld, 'a', { actions: [{ type: 'swap', swap: { meldId: 'm1', joker: J(), card: c('6', 'hearts', 1) } }], discard: c('2', 'spades') }).map((v) => v.code)).toEqual([
      'contract_not_met',
    ]);
  });

  it('option 9.5 requires exactly the contract length; 9.7 requires using the card from the discard pile', () => {
    const run4 = [c('5', 'hearts'), c('6', 'hearts'), c('7', 'hearts'), c('8', 'hearts')];
    let g = setup({ a: [...run4, c('2', 'spades')] }, { options: { exactContractLength: true } });
    g = { ...g, round: { ...g.round!, turns: { a: 1, b: 1, c: 1 } } };
    expect(checkTurn(g, 'a', { actions: [{ type: 'meld', meld: { kind: 'run', cards: run4 } }], discard: c('2', 'spades') }).map((v) => v.code)).toEqual([
      'contract_not_met',
    ]);

    let h = setup({ a: [c('2', 'spades'), ...RANKS.slice(0, 12).map((r) => c(r, 'clubs', 1))], b: [c('3', 'spades'), c('4', 'spades')] }, { options: { discardMustBeUsed: true } });
    h = playTurn(h, 'a', { actions: [], discard: c('2', 'spades') });
    h = draw(h, 'b', 'discard', rng);
    expect(checkTurn(h, 'b', { actions: [], discard: c('3', 'spades') }).map((v) => v.code)).toEqual(['discard_card_unused']);
  });

  it('refuses impossible turns: not your turn, card not in hand, nothing left to discard', () => {
    const g = setup({ a: [...runCards], b: filler(12, 'spades'), c: filler(12, 'diamonds') });
    expect(() => playTurn(g, 'b', { actions: [], discard: filler(1, 'spades')[0]! })).toThrow('not_your_turn');
    expect(() => playTurn(g, 'a', { actions: [], discard: c('A', 'diamonds') })).toThrow('card_not_in_hand');
    expect(() => playTurn(g, 'a', { actions: [{ type: 'meld', meld: { kind: 'run', cards: runCards } }], discard: runCards[0]! })).toThrow(
      'no_card_to_discard',
    );
  });

  it('a full random game runs through all 8 rounds when nobody lays anything', () => {
    let g = newPlayGame({ id: 'g', now: 't', players, firstDealer: 0, rounds: standardRounds() }, seededRandom(9));
    let safety = 0;
    while (!g.finished && safety++ < 20_000) {
      if (g.round!.phase === 'over') {
        g = finishRound(g, seededRandom(safety));
        continue;
      }
      g = passTurns(g, 1);
    }
    expect(g.finished).toBe(true);
    expect(g.results).toHaveLength(8);
    expect(g.results.every((r) => r.winnerId === null)).toBe(true);
  });
});

describe('arranging selected cards (UI helpers)', () => {
  it('orders a run, fills gaps with jokers and wraps over the corner', () => {
    expect(arrangeRun([c('7', 'hearts'), c('5', 'hearts'), J()])).toEqual([c('5', 'hearts'), J(), c('7', 'hearts')]);
    expect(arrangeRun([c('2', 'clubs'), c('K', 'clubs'), c('A', 'clubs')])).toEqual([c('K', 'clubs'), c('A', 'clubs'), c('2', 'clubs')]);
    expect(arrangeRun([c('5', 'hearts'), c('6', 'hearts'), J()])).toEqual([c('5', 'hearts'), c('6', 'hearts'), J()]);
    expect(arrangeRun([c('5', 'hearts'), c('6', 'hearts'), J()], true)).toEqual([J(), c('5', 'hearts'), c('6', 'hearts')]);
    expect(checkRun(arrangeRun([c('9', 'spades'), c('Q', 'spades'), J(0), J(1), c('J', 'spades')]), rules).ok).toBe(true);
  });

  it('lists the possible joker suits in a set', () => {
    expect(jokerSuitChoices([c('8', 'clubs'), c('8', 'hearts'), J()]).map((a) => a[J()])).toEqual(['spades', 'diamonds']);
    expect(jokerSuitChoices([c('8', 'clubs'), c('8', 'spades'), c('8', 'hearts'), J()]).map((a) => a[J()])).toEqual(['diamonds']);
    expect(jokerSuitChoices([c('8', 'clubs'), c('8', 'hearts')])).toEqual([]);
  });
});

describe('leaving (8.1), timer (4.1) and custom rounds (9.13)', () => {
  const filler = (n: number, suit: Suit = 'clubs') => RANKS.slice(0, n).map((r) => c(r, suit, 1));

  it('a player who leaves is skipped; 500 more than the worst remaining; one left ends the game', () => {
    let g = setup({ a: filler(13), b: filler(12, 'spades'), c: filler(12, 'diamonds') });
    g = playTurn(g, 'a', { actions: [], discard: filler(1)[0]! });
    g = leaveGame(g, 'b'); // b was next
    expect(g.round!.current).toBe(2);
    expect(g.round!.phase).toBe('draw');
    expect(g.round!.hands.b).toBeUndefined();
    g = draw(g, 'c', 'pile', rng);
    g = playTurn(g, 'c', { actions: [], discard: g.round!.hands.c!.at(-1)! });
    expect(g.round!.current).toBe(0); // b skipped
    // End the round: a goes out.
    g = { ...g, round: { ...g.round!, phase: 'play', hands: { ...g.round!.hands, a: [c('5', 'hearts'), c('6', 'hearts'), c('7', 'hearts'), c('2', 'hearts')] }, turns: { a: 1, c: 1 } } };
    g = playTurn(g, 'a', { actions: [{ type: 'meld', meld: { kind: 'run', cards: [c('5', 'hearts'), c('6', 'hearts'), c('7', 'hearts')] } }], discard: c('2', 'hearts') });
    g = finishRound(g, rng);
    expect(g.results[0]!.points.b).toBeUndefined();
    expect(Object.keys(g.round!.hands).sort()).toEqual(['a', 'c']);
    const cPoints = g.results[0]!.points.c!;
    const st = playStandings(g);
    expect(st.find((s) => s.playerId === 'b')).toMatchObject({ total: cPoints + 500, place: 3 });
    g = leaveGame(g, 'c');
    expect(g.finished).toBe(true);
    expect(() => leaveGame(g, 'a')).toThrow('game_finished');
  });

  it('the dealer moves on past players who left', () => {
    let g = newPlayGame({ id: 'g', now: 't', players: [...players, { id: 'd', name: 'Dora' }], firstDealer: 0 }, seededRandom(4));
    g = leaveGame(g, 'b');
    g = { ...g, round: { ...g.round!, phase: 'over', winner: null } };
    g = finishRound(g, rng);
    expect(g.round!.dealer).toBe(2); // a dealt, b left → c deals
    expect(g.round!.current).toBe(3);
  });

  it('the timer draws and discards a weighted random card, never the card from the discard pile', () => {
    const hand = [c('8', 'clubs'), c('8', 'hearts'), J(), c('K', 'diamonds'), c('2', 'spades')];
    expect(discardWeight(c('8', 'clubs'), hand)).toBe(2); // could become a set
    expect(discardWeight(J(), hand)).toBe(1);
    expect(discardWeight(c('K', 'diamonds'), hand)).toBe(4); // single card
    let g = setup({ a: filler(13), b: [...hand, ...filler(7, 'spades').slice(2)], c: filler(12, 'diamonds') });
    g = playTurn(g, 'a', { actions: [], discard: filler(1)[0]! });
    const top = g.round!.discardPile.at(-1)!;
    for (let seed = 0; seed < 20; seed++) {
      const fromDiscard = draw(g, 'b', 'discard', rng);
      const after = autoTurn(fromDiscard, 'b', seededRandom(seed));
      expect(after.round!.discardPile.at(-1)).not.toBe(top);
      expect(after.round!.current).toBe(2);
      expect(after.round!.log.at(-1)).toEqual({ type: 'timeout', player: 'b' });
    }
    const auto = autoTurn(g, 'b', seededRandom(1)); // not drawn yet: draws from the pile first
    expect(auto.round!.hands.b).toHaveLength(g.round!.hands.b!.length);
  });

  it('custom rounds are playable with their own combinations or as a hand round', () => {
    const rounds = [
      { contract: null, customName: '2 Sätze', isHand: false, requirements: [{ kind: 'set' as const, length: 3 }, { kind: 'set' as const, length: 3 }] },
      { contract: null, customName: 'Finale', isHand: true },
    ];
    const g = newPlayGame({ id: 'g', now: 't', players, firstDealer: 0, rounds }, rng);
    expect(g.rounds).toHaveLength(2);
    expect(() =>
      newPlayGame({ id: 'g', now: 't', players, firstDealer: 0, rounds: [{ contract: null, customName: 'X', isHand: false, requirements: [{ kind: 'set', length: 5 }] }] }, rng),
    ).toThrow('rounds_not_playable');
    const sets = [SUITS.slice(0, 3).map((s) => c('9', s)), SUITS.slice(0, 3).map((s) => c('4', s))];
    let h = setup({ a: [...sets.flat(), c('2', 'hearts', 1)] });
    h = { ...h, rounds, round: { ...h.round!, turns: { a: 1, b: 1, c: 1 } } };
    const turn = (n: number): TurnInput => ({
      actions: sets.slice(0, n).map((cards) => ({ type: 'meld' as const, meld: { kind: 'set' as const, cards } })),
      discard: c('2', 'hearts', 1),
    });
    expect(checkTurn(h, 'a', turn(1)).map((v) => v.code)).toEqual(['contract_not_met']);
    expect(checkTurn(h, 'a', turn(2))).toEqual([]);
  });
});

describe('robber rummy (9.1)', () => {
  const H = (r: Rank) => c(r, 'hearts');
  const run6 = [H('5'), H('6'), J(), H('8'), H('9'), H('10')]; // joker = 7♥
  const tableWith = (g: PlayGame, melds: { cards: CardId[]; owner: string; kind?: 'run' | 'set' }[]) => ({
    ...g,
    round: {
      ...g.round!,
      turns: { a: 1, b: 1, c: 1 },
      cameOut: { a: true, b: true, c: false },
      melds: melds.map((m, i) => buildMeld(`t${i + 1}`, m.owner, { kind: m.kind ?? 'run', cards: m.cards }, rules).meld),
    },
  });

  it('splits a run around the joker; the joker keeps its card', () => {
    let g = setup({ a: [c('2', 'clubs'), c('3', 'clubs')] }, { options: { robberRummy: true } });
    g = tableWith(g, [{ cards: run6, owner: 'b' }]);
    // Take nothing but split: take 8♥ 9♥ 10♥ and lay them as a new run.
    const turn: TurnInput = {
      actions: [
        { type: 'take', take: { meldId: 't1', cards: [H('8'), H('9'), H('10')] } },
        { type: 'meld', meld: { kind: 'run', cards: [H('8'), H('9'), H('10')] } },
      ],
      discard: c('2', 'clubs'),
    };
    expect(checkTurn(g, 'a', turn)).toEqual([]);
    const after = playTurn(g, 'a', turn);
    expect(after.round!.melds.map((m) => m.cards.length)).toEqual([3, 3]);
    expect(after.round!.melds[0]!.faces[2]).toEqual({ suit: 'hearts', rank: '7' });
    expect(after.round!.melds[1]!.owner).toBe('a'); // new combination belongs to the builder
  });

  it('end cards may be taken while 3 connected cards remain; the joker may not move or change its card', () => {
    const base = () => tableWith(setup({ a: [H('J'), H('Q'), c('2', 'clubs')] }, { options: { robberRummy: true } }), [{ cards: run6, owner: 'b' }]);
    const ok: TurnInput = {
      actions: [
        { type: 'take', take: { meldId: 't1', cards: [H('10')] } },
        { type: 'meld', meld: { kind: 'run', cards: [H('10'), H('J'), H('Q')] } },
      ],
      discard: c('2', 'clubs'),
    };
    expect(checkTurn(base(), 'a', ok)).toEqual([]);
    const jokerTaken: TurnInput = {
      actions: [
        { type: 'take', take: { meldId: 't1', cards: [J()] } },
        { type: 'meld', meld: { kind: 'run', cards: [H('J'), H('Q'), J()] } },
      ],
      discard: c('2', 'clubs'),
    };
    expect(checkTurn(base(), 'a', jokerTaken).map((v) => v.code)).toContain('joker_moved');
    // Taking 5♥ and 6♥ leaves J 8 9 10: the joker would become the 7… still 7 – fine;
    // taking 8♥ 9♥ 10♥ AND laying 6♥ elsewhere leaves 5 J: too short.
    const tooShort: TurnInput = {
      actions: [{ type: 'take', take: { meldId: 't1', cards: [H('6')] } }, { type: 'meld', meld: { kind: 'run', cards: [H('6'), H('J'), H('Q')] } }],
      discard: c('2', 'clubs'),
    };
    expect(checkTurn(base(), 'a', tooShort).map((v) => v.code)).toContain('invalid_meld');
  });

  it('a combination may be dissolved completely; cards from the table must go back before the discard', () => {
    let g = setup({ a: [c('2', 'clubs'), c('3', 'clubs')] }, { options: { robberRummy: true } });
    const set3 = SUITS.slice(0, 3).map((s) => c('9', s));
    g = tableWith(g, [{ cards: set3, owner: 'b', kind: 'set' }, { cards: [c('10', 'diamonds'), c('J', 'diamonds'), c('Q', 'diamonds')], owner: 'b' }]);
    expect(() => playTurn(g, 'a', { actions: [{ type: 'take', take: { meldId: 't1', cards: [set3[0]!] } }], discard: c('2', 'clubs') })).toThrow(
      'table_cards_left',
    );
    const take9d: TurnInput = {
      actions: [{ type: 'take', take: { meldId: 't2', cards: [c('Q', 'diamonds')] } }, { type: 'meld', meld: { kind: 'run', cards: [c('Q', 'diamonds')] } }],
      discard: c('2', 'clubs'),
    };
    expect(checkTurn(g, 'a', take9d).map((v) => v.code)).toContain('invalid_meld');
  });

  it('needs the option, and the contract must come from the hand', () => {
    const g0 = setup({ a: [H('J'), H('Q'), c('2', 'clubs')] });
    const g = tableWith(g0, [{ cards: run6, owner: 'b' }]);
    expect(() => checkTurn(g, 'a', { actions: [{ type: 'take', take: { meldId: 't1', cards: [H('10')] } }], discard: c('2', 'clubs') })).toThrow('robber_off');
    // c has not come out: a run made with a card from the table does not count for the contract.
    let h = setup({ c: [H('J'), H('Q'), c('2', 'clubs')] }, { options: { robberRummy: true } });
    h = tableWith(h, [{ cards: run6, owner: 'b' }]);
    h = { ...h, round: { ...h.round!, current: 2 } };
    const turn: TurnInput = {
      actions: [{ type: 'take', take: { meldId: 't1', cards: [H('10')] } }, { type: 'meld', meld: { kind: 'run', cards: [H('10'), H('J'), H('Q')] } }],
      discard: c('2', 'clubs'),
    };
    expect(checkTurn(h, 'c', turn).map((v) => v.code)).toContain('contract_not_met');
  });
});

describe('practice hints (9.14)', () => {
  const r = { limitedRunLength: false };
  it('marks combinations in the hand and says whether the contract can be laid', () => {
    const hand = [c('5', 'hearts'), c('6', 'hearts'), c('7', 'hearts'), c('9', 'clubs'), c('9', 'spades'), J(), c('K', 'diamonds')];
    const marked = cardsInCombinations(hand, r);
    expect([...marked].sort((a, b) => a - b)).toEqual([c('5', 'hearts'), c('6', 'hearts'), c('7', 'hearts')].sort((a, b) => a - b));
    expect(contractStatus(hand, CONTRACT_REQUIREMENTS.run3set3!, r).canComeOut).toBe(true); // set 9♣ 9♠ + joker
    const st = contractStatus(hand, CONTRACT_REQUIREMENTS.run7!, r);
    expect(st.canComeOut).toBe(false);
    expect(st.best).toEqual([4]); // 5 6 7 + one joker
  });

  it('finds whether the hand round can be laid at once', () => {
    const twelve = [...RANKS.slice(0, 6).map((x) => c(x, 'hearts')), ...RANKS.slice(6, 12).map((x) => c(x, 'clubs'))];
    expect(canLayAllButOne([...twelve, c('2', 'diamonds')], r)).toBe(true);
    expect(canLayAllButOne([...twelve.slice(0, 11), c('2', 'diamonds'), c('9', 'diamonds')], r)).toBe(false);
  });

  it('tips the least useful card to discard and where cards can be laid off', () => {
    const hand = [c('5', 'hearts'), c('6', 'hearts'), c('K', 'diamonds'), c('3', 'clubs'), J()];
    expect(discardTip(hand)).toBe(c('K', 'diamonds'));
    // Never a card of a complete combination: Q-K-A-2-3 of clubs over the corner keeps the ace.
    const corner = [c('2', 'clubs'), c('3', 'clubs'), c('Q', 'clubs'), c('K', 'clubs'), c('A', 'clubs'), c('3', 'spades'), c('4', 'hearts'), c('6', 'hearts')];
    expect(discardTip(corner, null, r)).toBe(c('6', 'hearts')); // not the ace of the run
    // Not a card that fits the table: the queen can take the joker's place in 10-J-joker-K-A.
    const spades = buildMeld('m3', 'a', { kind: 'run', cards: [c('10', 'spades'), c('J', 'spades'), J(1), c('K', 'spades'), c('A', 'spades')] }, r).meld;
    const five = [c('4', 'clubs'), c('8', 'clubs'), c('4', 'spades'), c('8', 'spades'), c('Q', 'spades')];
    expect(discardTip(five, null, r)).toBe(c('Q', 'spades')); // the hand alone
    expect(discardTip(five, null, r, [spades])).not.toBe(c('Q', 'spades'));
    const run = buildMeld('m1', 'b', { kind: 'run', cards: [c('8', 'spades'), J(1), c('10', 'spades')] }, r).meld;
    const set = buildMeld('m2', 'b', { kind: 'set', cards: [c('Q', 'clubs'), c('Q', 'hearts'), c('Q', 'spades')] }, r).meld;
    expect(layoffTargets([run, set], [c('J', 'spades')], r)).toEqual(['m1']);
    expect(layoffTargets([run, set], [c('9', 'spades')], r)).toEqual(['m1']); // swap for the joker
    expect(layoffTargets([run, set], [c('Q', 'diamonds')], r)).toEqual(['m2']);
  });
});

describe('statistics (2.6)', () => {
  const finishedGame = (winnerIsA: boolean, finishedAt: string, extra: Partial<PlayGame['options']> = {}) => {
    let g = setup({ a: [c('5', 'hearts'), c('6', 'hearts'), c('7', 'hearts'), c('2', 'clubs')], b: [J(), c('A', 'spades')], c: [c('K', 'diamonds')] }, { options: extra });
    g = { ...g, id: finishedAt, rounds: g.rounds.slice(0, 1), players: g.players.map((p) => (p.id === 'a' ? { ...p, accountId: 'acc-a' } : p)) };
    g = { ...g, round: { ...g.round!, turns: { a: 1, b: 1, c: 1 } } };
    if (winnerIsA) {
      g = playTurn(g, 'a', { actions: [{ type: 'meld', meld: { kind: 'run', cards: [c('5', 'hearts'), c('6', 'hearts'), c('7', 'hearts')] } }], discard: c('2', 'clubs') }, finishedAt);
    } else {
      g = { ...g, round: { ...g.round!, phase: 'over', winner: 'c', hands: { ...g.round!.hands, c: [] } } };
    }
    return finishRound(g, rng, finishedAt);
  };

  it('summarises a finished game without guest names; practice games do not count', () => {
    const g = finishedGame(true, '2026-11-01T10:00:00Z');
    const s = summarizeGame(g)!;
    expect(s.ruleSet).toBe('rounds:run3'); // only one round in this test game
    expect(ruleSetKey(g.options, standardRounds())).toBe('standard');
    expect(s.players.map((p) => [p.accountId, p.guest, p.place])).toEqual([
      ['acc-a', null, 1],
      [null, 1, 3],
      [null, 2, 2],
    ]);
    expect(JSON.stringify(s)).not.toContain('Ben');
    expect(s.rounds[0]!.players[0]).toMatchObject({ points: 0, turns: 1, melds: [{ kind: 'run', length: 3 }] });
    expect(s.rounds[0]!.players[1]!.cardsLeft).toEqual([J(), c('A', 'spades')]);
    expect(summarizeGame({ ...g, options: { ...g.options, practiceMode: true } })).toBeNull();
    expect(ruleSetKey({ ...g.options, robberRummy: true }, g.rounds)).toBe('robberRummy|rounds:run3');
  });

  it('computes figures and badges for an account', () => {
    const games = [
      finishedGame(true, '2026-09-01T10:00:00Z'),
      finishedGame(true, '2026-10-01T10:00:00Z'),
      finishedGame(false, '2026-11-01T10:00:00Z'),
    ].map((g) => summarizeGame(g)!);
    const st = computeStats(games, 'acc-a', { period: 'all', ruleSet: 'all', now: '2026-11-29T00:00:00Z' });
    expect(st.games).toBe(3);
    expect(st.wins).toBe(2);
    expect(st.longestStreak).toBe(2);
    expect(st.currentStreak).toBe(0);
    expect(st.perRound[0]).toMatchObject({ contract: 'run3', played: 3, wentOut: 2 });
    expect(st.runsLaid).toBe(2);
    expect(st.gamesPerMonth).toEqual([
      { month: '2026-09', games: 1 },
      { month: '2026-10', games: 1 },
      { month: '2026-11', games: 1 },
    ]);
    expect(computeStats(games, 'acc-a', { period: '3months', ruleSet: 'all', now: '2026-12-15T00:00:00Z' }).games).toBe(2);
    const badges = computeBadges(games, 'acc-a');
    expect(badges.find((b) => b.id === 'firstWin')!.reached).toBe(1);
    expect(badges.find((b) => b.id === 'cleanGame')!.reached).toBe(1);
    expect(badges.find((b) => b.id === 'regular')!.reached).toBe(0);
    const before = computeBadges(games.slice(0, 0), 'acc-a');
    expect(newBadges(before, badges).map((b) => b.id)).toEqual(['firstGame', 'firstWin', 'instantHand', 'cleanGame']);
  });
});
