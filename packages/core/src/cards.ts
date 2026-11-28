/**
 * Card model and card values (rulebook sections 1 and 8).
 */

/** Suit order: clubs > spades > hearts > diamonds (rulebook 1). */
export const SUITS = ['clubs', 'spades', 'hearts', 'diamonds'] as const;
export type Suit = (typeof SUITS)[number];

export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'] as const;
export type Rank = (typeof RANKS)[number];

/** Everything that can be counted as a remaining card. */
export const COUNTABLE = [...RANKS, 'JOKER'] as const;
export type Countable = (typeof COUNTABLE)[number];

/** Deck composition: 2 decks of 52 cards + 3 jokers each = 110 cards. */
export const DECKS = 2;
export const JOKERS_PER_DECK = 3;
export const CARDS_PER_DECK = 52 + JOKERS_PER_DECK;
export const TOTAL_CARDS = DECKS * CARDS_PER_DECK;

/** Point value of a remaining card (rulebook 8). */
export function cardValue(card: Countable): number {
  switch (card) {
    case 'JOKER':
      return 50;
    case 'A':
      return 11;
    case 'J':
    case 'Q':
    case 'K':
      return 10;
    default:
      return Number(card);
  }
}

/** Number of each countable card left in a hand. */
export type CardCounts = Partial<Record<Countable, number>>;

/** Sum of the values of the given remaining cards. */
export function sumCards(counts: CardCounts): number {
  let total = 0;
  for (const card of COUNTABLE) {
    const n = counts[card] ?? 0;
    if (!Number.isInteger(n) || n < 0) {
      throw new RangeError(`Invalid count for ${card}: ${n}`);
    }
    total += n * cardValue(card);
  }
  return total;
}

/** Total number of cards in the given counts. */
export function countCards(counts: CardCounts): number {
  return COUNTABLE.reduce((n, c) => n + (counts[c] ?? 0), 0);
}
