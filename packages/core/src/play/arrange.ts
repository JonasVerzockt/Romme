/**
 * Helpers for the UI: put selected cards into table order before laying them.
 */
import { SUITS, type Suit } from '../cards';
import { cardOf, isJoker, rankIndex, type CardId } from './cards';
import { checkRun, checkSet, layOff, type Face, type Meld, type MeldKind, type MeldRules } from './melds';

/**
 * Orders cards (one suit, any order) into a run with the fewest gaps; jokers
 * fill the gaps, spare jokers go to the ends (`spareAtStart`: first to the
 * low end). Returns the cards unchanged in sorted order if no run is possible
 * – the rule check then explains why.
 */
export function arrangeRun(cards: readonly CardId[], spareAtStart = false): CardId[] {
  const jokers = cards.filter(isJoker);
  const real = cards.filter((c) => !isJoker(c));
  if (real.length === 0) return [...cards];
  const suits = new Set(real.map((c) => cardOf(c).suit));
  const byRank = [...real].sort((a, b) => rankIndex(cardOf(a).rank!) - rankIndex(cardOf(b).rank!) || a - b);
  if (suits.size > 1) return [...byRank, ...jokers];

  let best: { offsets: Map<CardId, number>; span: number } | null = null;
  for (const startCard of byRank) {
    const s = rankIndex(cardOf(startCard).rank!);
    const sorted = [...byRank].sort(
      (a, b) => ((rankIndex(cardOf(a).rank!) - s + 13) % 13) - ((rankIndex(cardOf(b).rank!) - s + 13) % 13),
    );
    const offsets = new Map<CardId, number>();
    let last = -1;
    for (const c of sorted) {
      let o = (rankIndex(cardOf(c).rank!) - s + 13) % 13;
      while (o <= last) o += 13; // same rank again: next time round
      offsets.set(c, o);
      last = o;
    }
    const span = last + 1;
    if (!best || span < best.span) best = { offsets, span };
  }
  const gaps = best!.span - real.length;
  if (gaps > jokers.length) return [...byRank, ...jokers];
  const row: (CardId | null)[] = Array.from({ length: best!.span }, () => null);
  for (const [c, o] of best!.offsets) row[o] = c;
  const spare = [...jokers];
  const filled = row.map((c) => c ?? spare.shift()!);
  const start: CardId[] = [];
  const end: CardId[] = [];
  spare.forEach((j, i) => ((i % 2 === 0) === spareAtStart ? start : end).push(j));
  return [...start, ...filled, ...end];
}

/** The ways the jokers in a set can be assigned to suits (empty if none or the set is invalid). */
export function jokerSuitChoices(cards: readonly CardId[]): Record<number, Suit>[] {
  const jokers = cards.filter(isJoker);
  if (jokers.length === 0) return [];
  const out: Record<number, Suit>[] = [];
  const walk = (i: number, acc: Record<number, Suit>) => {
    if (i === jokers.length) {
      if (checkSet(cards, acc).ok) out.push({ ...acc });
      return;
    }
    for (const s of SUITS) {
      if (Object.values(acc).includes(s)) continue;
      walk(i + 1, { ...acc, [jokers[i]!]: s });
    }
  };
  walk(0, {});
  // The same suits for interchangeable jokers count once.
  const seen = new Set<string>();
  return out.filter((a) => {
    const key = Object.values(a).sort().join(',');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** One way to lay the selected cards as a new combination (run or set). */
export interface MeldOption {
  kind: MeldKind;
  /** In table order (runs low to high, sets in suit order). */
  cards: CardId[];
  /** Sets only: the suit each joker stands for. */
  jokerSuits?: Record<number, Suit>;
  /** The card every position stands for (jokers and aces included). */
  faces: (Face | null)[];
}

/**
 * Every valid way to lay the cards as a run: for each possible lowest card the
 * jokers fill the gaps and the ends, the ace may lie low (A-2-3), high (Q-K-A)
 * or round the corner (K-A-2). Runs longer than 13 cards: only the two joker-end variants.
 */
function runOptions(cards: readonly CardId[], rules: MeldRules): MeldOption[] {
  const real = cards.filter((c) => !isJoker(c));
  const jokers = cards.filter(isJoker);
  const len = cards.length;
  if (real.length === 0 || len < 3) return [];
  if (new Set(real.map((c) => cardOf(c).suit)).size > 1) return [];
  const out: MeldOption[] = [];
  if (len > 13) {
    const seen = new Set<string>();
    for (const atStart of [false, true]) {
      const arranged = arrangeRun(cards, atStart);
      const check = checkRun(arranged, rules);
      const key = JSON.stringify(check.faces);
      if (check.ok && !seen.has(key)) {
        seen.add(key);
        out.push({ kind: 'run', cards: arranged, faces: check.faces });
      }
    }
    return out;
  }
  // 13 different cards without joker form a closed circle: only the ace low or high matters.
  const starts = jokers.length === 0 && len === 13 ? [0, 12] : Array.from({ length: 13 }, (_, i) => i);
  for (const s of starts) {
    const row: (CardId | null)[] = Array.from({ length: len }, () => null);
    let fits = true;
    for (const c of real) {
      const o = (rankIndex(cardOf(c).rank!) - s + 13) % 13;
      if (o >= len || row[o] !== null) {
        fits = false;
        break;
      }
      row[o] = c;
    }
    if (!fits) continue;
    const spare = [...jokers];
    const arranged = row.map((c) => c ?? spare.shift()!);
    const check = checkRun(arranged, rules);
    if (check.ok) out.push({ kind: 'run', cards: arranged, faces: check.faces });
  }
  return out;
}

function setOptions(cards: readonly CardId[]): MeldOption[] {
  if (cards.length < 3 || cards.length > 4) return [];
  const choices = jokerSuitChoices(cards);
  if (choices.length === 0) {
    const check = checkSet(cards);
    return check.ok ? [{ kind: 'set', cards: check.ordered, faces: check.faces }] : [];
  }
  return choices.map((jokerSuits) => {
    const check = checkSet(cards, jokerSuits);
    return { kind: 'set' as const, cards: check.ordered, jokerSuits, faces: check.faces };
  });
}

/**
 * All valid ways to lay the selected cards as one new combination. The app decides run
 * or set by the cards themselves; with more than one entry the player is asked where
 * the joker or the ace goes. Empty if the cards form no valid combination.
 */
export function meldOptions(cards: readonly CardId[], rules: MeldRules): MeldOption[] {
  return [...runOptions(cards, rules), ...setOptions(cards)];
}

/**
 * The kind to build when the cards form no valid combination (so the rule check can say
 * why, or a challenge can follow): a set if the real cards share one rank, else a run.
 */
export function guessKind(cards: readonly CardId[]): MeldKind {
  const real = cards.filter((c) => !isJoker(c));
  return real.length >= 2 && new Set(real.map((c) => cardOf(c).rank)).size === 1 ? 'set' : 'run';
}

/** One way to lay cards off on an existing combination. */
export interface LayoffOption {
  cards: CardId[];
  /** Runs: before the lowest card instead of after the highest. */
  atStart?: boolean;
  /** Sets: the suit each new joker stands for. */
  jokerSuits?: Record<number, Suit>;
  /** The card each of the laid cards stands for. */
  faces: (Face | null)[];
}

/** All valid ways to lay the cards off on the meld: at the start or the end of a run, joker suits in a set. */
export function layoffOptions(meld: Meld, cards: readonly CardId[], rules: MeldRules): LayoffOption[] {
  const k = cards.length;
  if (k === 0 || meld.faces.some((f) => !f)) return [];
  const out: LayoffOption[] = [];
  if (meld.kind === 'run') {
    const first = meld.faces[0]!;
    const last = meld.faces[meld.faces.length - 1]!;
    const jokers = cards.filter(isJoker);
    const real = cards.filter((c) => !isJoker(c));
    for (const atStart of [false, true]) {
      const base = atStart ? rankIndex(first.rank) - k : rankIndex(last.rank) + 1;
      const row: (CardId | null)[] = Array.from({ length: k }, () => null);
      let fits = true;
      for (const c of real) {
        const o = (((rankIndex(cardOf(c).rank!) - base) % 13) + 13) % 13;
        if (o >= k || row[o] !== null) {
          fits = false;
          break;
        }
        row[o] = c;
      }
      if (!fits) continue;
      const spare = [...jokers];
      const arranged = row.map((c) => c ?? spare.shift()!);
      const res = layOff(meld, { meldId: meld.id, cards: arranged, atStart }, rules);
      if (!res.check.ok) continue;
      out.push({ cards: arranged, atStart, faces: atStart ? res.meld.faces.slice(0, k) : res.meld.faces.slice(-k) });
    }
    return out;
  }
  const facesOf = (res: ReturnType<typeof layOff>) => cards.map((c) => res.meld.faces[res.meld.cards.indexOf(c)] ?? null);
  const jokers = cards.filter(isJoker);
  if (jokers.length === 0) {
    const res = layOff(meld, { meldId: meld.id, cards: [...cards] }, rules);
    return res.check.ok ? [{ cards: [...cards], faces: facesOf(res) }] : [];
  }
  const taken = new Set(meld.faces.map((f) => f!.suit));
  const seen = new Set<string>();
  const walk = (i: number, acc: Record<number, Suit>) => {
    if (i === jokers.length) {
      const key = Object.values(acc).sort().join(',');
      if (seen.has(key)) return;
      const res = layOff(meld, { meldId: meld.id, cards: [...cards], jokerSuits: acc }, rules);
      if (!res.check.ok) return;
      seen.add(key);
      out.push({ cards: [...cards], jokerSuits: { ...acc }, faces: facesOf(res) });
      return;
    }
    for (const s of SUITS) {
      if (taken.has(s) || Object.values(acc).includes(s)) continue;
      walk(i + 1, { ...acc, [jokers[i]!]: s });
    }
  };
  walk(0, {});
  return out;
}
