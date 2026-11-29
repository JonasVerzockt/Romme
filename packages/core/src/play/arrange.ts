/**
 * Helpers for the UI: put selected cards into table order before laying them.
 */
import { SUITS, type Suit } from '../cards';
import { cardOf, isJoker, rankIndex, type CardId } from './cards';
import { checkSet } from './melds';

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
