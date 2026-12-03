/**
 * Own order of the hand (3.6.0): the player drags cards; the order is kept per game, round and
 * player on this device only. Cards not in the saved order (newly drawn) go to the right end.
 */
import { play } from '@romme/core';

type CardId = number;

export type HandSort = 'suit' | 'rank' | 'custom';

export interface HandOrder {
  key: string;
  order: CardId[];
}

/** Kept orders (several players on one device, a few games side by side). */
export const MAX_HAND_ORDERS = 12;

/** The hand as shown: sorted automatically, or in the player's own order. */
export function arrangeHand(cards: readonly CardId[], sort: HandSort, saved: CardId[] | undefined): CardId[] {
  if (sort !== 'custom') return play.sortHand(cards, sort);
  if (!saved) return play.sortHand(cards, 'suit');
  const have = new Set(cards);
  const kept = saved.filter((c) => have.has(c));
  const known = new Set(kept);
  return [...kept, ...cards.filter((c) => !known.has(c))];
}

/** The shown hand with one card moved from index `from` to index `to`. */
export function moveCard(shown: readonly CardId[], from: number, to: number): CardId[] {
  const out = [...shown];
  if (from < 0 || from >= out.length) return out;
  const [c] = out.splice(from, 1);
  out.splice(Math.max(0, Math.min(out.length, to)), 0, c!);
  return out;
}

/** Saves an order under its key, newest first, at most MAX_HAND_ORDERS. */
export function rememberOrder(list: readonly HandOrder[], key: string, order: CardId[]): HandOrder[] {
  return [{ key, order }, ...list.filter((o) => o.key !== key)].slice(0, MAX_HAND_ORDERS);
}
