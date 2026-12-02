/**
 * Hints for the practice mode (option 9.14): combinations in the hand,
 * whether the round contract can be laid, a discard tip and where selected
 * cards can be laid off. Pure functions; the hand has at most ~14 cards.
 */
import { RANKS, SUITS } from '../cards';
import { cardOf, isJoker, playingCardValue, rankIndex, type CardId } from './cards';
import type { Requirement } from './contract';
import { discardWeight } from './game';
import { checkSet, layOff, swapJoker, type Meld, type MeldKind, type MeldRules } from './melds';
import { arrangeRun } from './arrange';

export interface Candidate {
  kind: MeldKind;
  /** Real cards used. */
  cards: CardId[];
  /** Jokers needed. */
  jokers: number;
  length: number;
}

/** Every combination that could be laid from the hand (one copy per card face). */
export function candidates(hand: readonly CardId[], rules: MeldRules): Candidate[] {
  const real = hand.filter((c) => !isJoker(c));
  const jokers = hand.filter(isJoker);
  const out: Candidate[] = [];
  const seen = new Set<string>();
  const add = (cand: Candidate) => {
    const key = `${cand.kind}:${[...cand.cards].sort((a, b) => a - b).join(',')}:${cand.jokers}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(cand);
    }
  };
  // Runs: every start and length, real cards where present, jokers in single gaps.
  for (const suit of SUITS) {
    const byRank = new Map<number, CardId>();
    for (const c of real) {
      const pc = cardOf(c);
      if (pc.suit === suit && !byRank.has(rankIndex(pc.rank!))) byRank.set(rankIndex(pc.rank!), c);
    }
    if (byRank.size === 0) continue;
    for (let s = 0; s < 13; s++) {
      for (let len = 3; len <= (rules.limitedRunLength ? 13 : 13); len++) {
        const cards: CardId[] = [];
        let gaps = 0;
        let prevGap = false;
        let ok = true;
        for (let k = 0; k < len; k++) {
          const c = byRank.get((s + k) % 13);
          if (c === undefined) {
            if (prevGap) {
              ok = false;
              break;
            }
            gaps++;
            prevGap = true;
          } else {
            cards.push(c);
            prevGap = false;
          }
        }
        if (!ok || gaps > jokers.length || cards.length === 0) continue;
        add({ kind: 'run', cards, jokers: gaps, length: len });
      }
    }
  }
  // Sets: per rank, subsets of the available suits, filled up with jokers.
  for (const rank of RANKS) {
    const bySuit = SUITS.map((s) => real.find((c) => cardOf(c).rank === rank && cardOf(c).suit === s)).filter(
      (c): c is CardId => c !== undefined,
    );
    const subsets = (arr: CardId[]): CardId[][] =>
      arr.reduce<CardId[][]>((acc, x) => acc.concat(acc.map((a) => [...a, x])), [[]]);
    for (const sub of subsets(bySuit)) {
      for (const size of [3, 4]) {
        const j = size - sub.length;
        if (sub.length === 0 || j < 0 || j > jokers.length) continue;
        if (checkSet([...sub, ...jokers.slice(0, j)]).ok) add({ kind: 'set', cards: sub, jokers: j, length: size });
      }
    }
  }
  return out;
}

/** Cards that already form a combination on their own, without jokers (hint a). */
export function cardsInCombinations(hand: readonly CardId[], rules: MeldRules): Set<CardId> {
  const set = new Set<CardId>();
  for (const cand of candidates(hand, rules)) if (cand.jokers === 0) cand.cards.forEach((c) => set.add(c));
  return set;
}

/**
 * Cards that form a combination only with the jokers in the hand (practice hint):
 * the real cards of such a combination plus the jokers themselves. Cards that already
 * form a combination without a joker are left out (see cardsInCombinations).
 */
export function cardsInJokerCombinations(hand: readonly CardId[], rules: MeldRules): Set<CardId> {
  const jokers = hand.filter(isJoker);
  const out = new Set<CardId>();
  if (jokers.length === 0) return out;
  const plain = cardsInCombinations(hand, rules);
  for (const cand of candidates(hand, rules)) {
    if (cand.jokers === 0 || cand.jokers > jokers.length) continue;
    const fresh = cand.cards.filter((c) => !plain.has(c));
    if (fresh.length === 0) continue;
    fresh.forEach((c) => out.add(c));
  }
  if (out.size) jokers.forEach((j) => out.add(j));
  return out;
}

export interface ContractStatus {
  /** The contract can be laid from this hand now. */
  canComeOut: boolean;
  /** Per requirement: the longest combination of that kind the hand allows on its own. */
  best: number[];
}

/** Whether the requirements can be laid from the hand, each from separate cards (hint b). */
export function contractStatus(
  hand: readonly CardId[],
  requirements: readonly Requirement[],
  rules: MeldRules,
  exact = false,
): ContractStatus {
  const cands = candidates(hand, rules);
  const jokers = hand.filter(isJoker).length;
  const fits = (r: Requirement, c: Candidate) => c.kind === r.kind && (exact ? c.length === r.length : c.length >= r.length);
  const best = requirements.map((r) => Math.max(0, ...cands.filter((c) => c.kind === r.kind).map((c) => c.length)));
  const search = (i: number, used: Set<CardId>, jokersLeft: number): boolean => {
    if (i === requirements.length) return true;
    return cands.some(
      (c) =>
        fits(requirements[i]!, c) &&
        c.jokers <= jokersLeft &&
        c.cards.every((x) => !used.has(x)) &&
        search(i + 1, new Set([...used, ...c.cards]), jokersLeft - c.jokers),
    );
  };
  // One card must stay for the discard.
  const enough = hand.length > requirements.reduce((s, r) => s + r.length, 0);
  return { canComeOut: enough && search(0, new Set(), jokers), best };
}

/** Hand round: can all cards but one be laid in combinations at once? */
export function canLayAllButOne(hand: readonly CardId[], rules: MeldRules): boolean {
  const cands = candidates(hand, rules);
  const real = hand.filter((c) => !isJoker(c));
  const jokers = hand.length - real.length;
  const cover = (left: CardId[], jokersLeft: number): boolean => {
    if (left.length === 0) return jokersLeft === 0;
    const first = left[0]!;
    return cands.some(
      (c) =>
        c.cards.includes(first) &&
        c.jokers <= jokersLeft &&
        c.cards.every((x) => left.includes(x)) &&
        cover(
          left.filter((x) => !c.cards.includes(x)),
          jokersLeft - c.jokers,
        ),
    );
  };
  // Either one real card is discarded, or a joker.
  if (jokers > 0 && cover(real, jokers - 1)) return true;
  return real.some((d) => cover(real.filter((x) => x !== d), jokers));
}

/**
 * The card that helps least (hint d): never a card of a complete combination or one that fits
 * a combination on the table (lay off or joker swap) when another card is left; then cards that
 * cannot become a combination, then the highest value; jokers last.
 */
export function discardTip(
  hand: readonly CardId[],
  exclude: CardId | null = null,
  rules: MeldRules = { limitedRunLength: false },
  table: readonly Meld[] = [],
): CardId | null {
  const pool = hand.filter((c) => c !== exclude);
  if (pool.length === 0) return null;
  const keep = cardsInCombinations(hand, rules);
  const fitsTable = (c: CardId) => table.length > 0 && layoffTargets(table, [c], rules).length > 0;
  const weight = (c: CardId) => (!isJoker(c) && (keep.has(c) || fitsTable(c)) ? 0 : discardWeight(c, hand));
  return [...pool].sort((a, b) => weight(b) - weight(a) || playingCardValue(b) - playingCardValue(a))[0]!;
}

/** Combinations on the table where the selected cards can be laid off or swapped for a joker (hint e). */
export function layoffTargets(melds: readonly Meld[], cards: readonly CardId[], rules: MeldRules): string[] {
  if (cards.length === 0) return [];
  return melds
    .filter((m) => {
      if (cards.length === 1 && !isJoker(cards[0]!)) {
        const joker = m.cards.find((c) => isJoker(c) && swapJoker(m, { meldId: m.id, joker: c, card: cards[0]! }).ok);
        if (joker !== undefined) return true;
      }
      if (m.kind === 'run') {
        return (
          layOff(m, { meldId: m.id, cards: arrangeRun(cards) }, rules).check.ok ||
          layOff(m, { meldId: m.id, cards: arrangeRun(cards, true), atStart: true }, rules).check.ok
        );
      }
      return layOff(m, { meldId: m.id, cards: [...cards] }, rules).check.ok;
    })
    .map((m) => m.id);
}

