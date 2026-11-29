/**
 * Combinations (rulebook 6): runs and sets, jokers, laying off and joker swaps.
 *
 * A meld stores its cards in table order (runs from low to high, sets in
 * suit order ♣ ♠ ♥ ♦) together with the card each position stands for, so a
 * joker always represents one fixed card.
 */
import { RANKS, SUITS, type Rank, type Suit } from '../cards';
import { cardOf, isJoker, rankIndex, type CardId } from './cards';

export type MeldKind = 'run' | 'set';

/** The card a position of a meld stands for (for real cards: the card itself). */
export interface Face {
  suit: Suit;
  rank: Rank;
}

export interface Meld {
  id: string;
  /** Player who laid it. */
  owner: string;
  kind: MeldKind;
  cards: CardId[];
  /** Same length as cards; null where the meld is not valid. */
  faces: (Face | null)[];
}

/** Reasons a combination is not valid (shown to the players after a challenge). */
export type MeldProblem =
  | 'too_short'
  | 'too_long'
  | 'mixed_suits'
  | 'not_in_sequence'
  | 'adjacent_jokers'
  | 'no_real_card'
  | 'mixed_ranks'
  | 'duplicate_suit'
  | 'too_many_jokers';

export interface MeldCheck {
  ok: boolean;
  problems: MeldProblem[];
  faces: (Face | null)[];
}

export interface MeldRules {
  /** Option 9.6: at most 13 cards, no card twice. */
  limitedRunLength: boolean;
}

const MIN_LENGTH = 3;

function hasAdjacentJokers(cards: readonly CardId[]): boolean {
  return cards.some((c, i) => i > 0 && isJoker(c) && isJoker(cards[i - 1]!));
}

/** Checks a run given in table order (low to high, may wrap K-A-2). */
export function checkRun(cards: readonly CardId[], rules: MeldRules): MeldCheck {
  const problems: MeldProblem[] = [];
  const none = cards.map(() => null);
  if (cards.length < MIN_LENGTH) problems.push('too_short');
  if (rules.limitedRunLength && cards.length > 13) problems.push('too_long');
  if (hasAdjacentJokers(cards)) problems.push('adjacent_jokers');
  const first = cards.findIndex((c) => !isJoker(c));
  if (first < 0) {
    problems.push('no_real_card');
    return { ok: false, problems, faces: none };
  }
  const anchor = cardOf(cards[first]!);
  const suit = anchor.suit!;
  const start = (((rankIndex(anchor.rank!) - first) % 13) + 13) % 13;
  cards.forEach((id, i) => {
    if (isJoker(id)) return;
    const c = cardOf(id);
    if (c.suit !== suit && !problems.includes('mixed_suits')) problems.push('mixed_suits');
    if (rankIndex(c.rank!) !== (start + i) % 13 && !problems.includes('not_in_sequence')) problems.push('not_in_sequence');
  });
  const ok = problems.length === 0;
  return {
    ok,
    problems,
    faces: ok ? cards.map((_, i) => ({ suit, rank: RANKS[(start + i) % 13]! })) : none,
  };
}

/**
 * Checks a set. `jokerSuits` says which suit each joker stands for; jokers
 * without one get the first free suit that keeps the set valid.
 * Returns the cards in table order (suit order).
 */
export function checkSet(
  cards: readonly CardId[],
  jokerSuits: Readonly<Record<number, Suit>> = {},
): MeldCheck & { ordered: CardId[] } {
  const problems: MeldProblem[] = [];
  const real = cards.filter((c) => !isJoker(c));
  const jokers = cards.filter(isJoker);
  const fail = (): MeldCheck & { ordered: CardId[] } => ({
    ok: false,
    problems,
    faces: cards.map(() => null),
    ordered: [...cards],
  });
  if (cards.length < MIN_LENGTH) problems.push('too_short');
  if (cards.length > 4) problems.push('too_long');
  if (real.length === 0) problems.push('no_real_card');
  const maxJokers = cards.length >= 4 ? 2 : 1;
  if (jokers.length > maxJokers) problems.push('too_many_jokers');
  if (real.length === 0) return fail();
  const rank = cardOf(real[0]!).rank!;
  if (real.some((c) => cardOf(c).rank !== rank)) problems.push('mixed_ranks');
  const used = new Set<Suit>();
  for (const c of real) {
    const s = cardOf(c).suit!;
    if (used.has(s)) problems.push('duplicate_suit');
    used.add(s);
  }
  if (problems.length) return fail();

  // Assign suits to jokers: given ones first, then try the free suits.
  const fixed = jokers.filter((j) => jokerSuits[j]);
  for (const j of fixed) {
    const s = jokerSuits[j]!;
    if (used.has(s)) {
      problems.push('duplicate_suit');
      return fail();
    }
    used.add(s);
  }
  const open = jokers.filter((j) => !jokerSuits[j]);
  const free = SUITS.filter((s) => !used.has(s));
  const tryAssign = (assigned: Map<CardId, Suit>, rest: CardId[], left: Suit[]): Map<CardId, Suit> | null => {
    if (rest.length === 0) {
      const order = orderSet(real, new Map([...fixed.map((j) => [j, jokerSuits[j]!] as const), ...assigned]));
      return hasAdjacentJokers(order) ? null : assigned;
    }
    for (const s of left) {
      const r = tryAssign(new Map([...assigned, [rest[0]!, s]]), rest.slice(1), left.filter((x) => x !== s));
      if (r) return r;
    }
    return null;
  };
  const auto = tryAssign(new Map(), open, free);
  const suits = new Map<CardId, Suit>([...fixed.map((j) => [j, jokerSuits[j]!] as const), ...(auto ?? new Map())]);
  if (!auto) {
    problems.push('adjacent_jokers');
    return fail();
  }
  const ordered = orderSet(real, suits);
  return {
    ok: true,
    problems,
    ordered,
    faces: ordered.map((c) => ({ suit: isJoker(c) ? suits.get(c)! : cardOf(c).suit!, rank })),
  };
}

function orderSet(real: readonly CardId[], jokerSuit: ReadonlyMap<CardId, Suit>): CardId[] {
  const suitOf = (c: CardId) => (isJoker(c) ? jokerSuit.get(c)! : cardOf(c).suit!);
  return [...real, ...jokerSuit.keys()].sort((a, b) => SUITS.indexOf(suitOf(a)) - SUITS.indexOf(suitOf(b)));
}

/** Input for a new meld from the hand. */
export interface MeldInput {
  kind: MeldKind;
  /** Runs: in order from low to high. Sets: any order. */
  cards: CardId[];
  /** Sets only: suit each joker stands for (optional). */
  jokerSuits?: Record<number, Suit>;
}

/** Builds a meld (also when invalid, for play with challenges). */
export function buildMeld(id: string, owner: string, input: MeldInput, rules: MeldRules): { meld: Meld; check: MeldCheck } {
  if (input.kind === 'run') {
    const check = checkRun(input.cards, rules);
    return { meld: { id, owner, kind: 'run', cards: [...input.cards], faces: check.faces }, check };
  }
  const check = checkSet(input.cards, input.jokerSuits);
  return { meld: { id, owner, kind: 'set', cards: check.ordered, faces: check.faces }, check };
}

/** Faces of the jokers already in a set, so they keep their suit when cards are added. */
function setJokerSuits(meld: Meld): Record<number, Suit> {
  const out: Record<number, Suit> = {};
  meld.cards.forEach((c, i) => {
    const f = meld.faces[i];
    if (isJoker(c) && f) out[c] = f.suit;
  });
  return out;
}

/** Laying off cards on a meld (runs: at the start or end). */
export interface LayoffInput {
  meldId: string;
  cards: CardId[];
  /** Runs only: add before the lowest card instead of after the highest. */
  atStart?: boolean;
  /** Sets only: suit each new joker stands for. */
  jokerSuits?: Record<number, Suit>;
}

export function layOff(meld: Meld, input: LayoffInput, rules: MeldRules): { meld: Meld; check: MeldCheck } {
  if (meld.kind === 'run') {
    const cards = input.atStart ? [...input.cards, ...meld.cards] : [...meld.cards, ...input.cards];
    const check = checkRun(cards, rules);
    // A joker already on the table keeps the card it stands for.
    const kept = check.ok && keepsJokerFaces(meld, cards, check.faces);
    return {
      meld: { ...meld, cards, faces: check.faces },
      check: kept || !check.ok ? check : { ok: false, problems: ['not_in_sequence'], faces: check.faces },
    };
  }
  const check = checkSet([...meld.cards, ...input.cards], { ...setJokerSuits(meld), ...input.jokerSuits });
  return { meld: { ...meld, cards: check.ordered, faces: check.faces }, check };
}

function keepsJokerFaces(before: Meld, cards: readonly CardId[], faces: readonly (Face | null)[]): boolean {
  return before.cards.every((c, i) => {
    if (!isJoker(c) || !before.faces[i]) return true;
    const j = cards.indexOf(c);
    const f = faces[j];
    return !!f && f.rank === before.faces[i]!.rank && f.suit === before.faces[i]!.suit;
  });
}

/** Swapping a joker on the table for exactly the card it stands for (rulebook 6.3). */
export interface SwapInput {
  meldId: string;
  joker: CardId;
  /** The real card from the hand. */
  card: CardId;
}

export function swapJoker(meld: Meld, input: SwapInput): { meld: Meld; ok: boolean } {
  const i = meld.cards.indexOf(input.joker);
  if (i < 0 || !isJoker(input.joker) || isJoker(input.card)) return { meld, ok: false };
  const face = meld.faces[i];
  const card = cardOf(input.card);
  const ok = !!face && face.rank === card.rank && face.suit === card.suit;
  if (!ok) return { meld, ok: false };
  const cards = [...meld.cards];
  cards[i] = input.card;
  return { meld: { ...meld, cards }, ok: true };
}

/** Whether a meld on the table is valid (e.g. after laying off in challenge mode). */
export function isValidMeld(meld: Meld): boolean {
  return meld.faces.length === meld.cards.length && meld.faces.every((f) => f !== null);
}
