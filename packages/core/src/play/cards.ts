/**
 * Physical cards for playing (phase 2): 2 decks × 52 cards + 6 jokers = 110,
 * each with a stable ID so that a game state is plain, serialisable data.
 */
import { cardValue, RANKS, SUITS, type Rank, type Suit } from '../cards';

/** 0–103: normal cards (two decks), 104–109: jokers. */
export type CardId = number;

export const NORMAL_CARDS = 104;
export const JOKER_COUNT = 6;
export const CARD_COUNT = NORMAL_CARDS + JOKER_COUNT;

export interface PlayingCard {
  id: CardId;
  joker: boolean;
  /** null for jokers. */
  suit: Suit | null;
  rank: Rank | null;
}

export function isValidCardId(id: unknown): id is CardId {
  return Number.isInteger(id) && (id as number) >= 0 && (id as number) < CARD_COUNT;
}

export function cardOf(id: CardId): PlayingCard {
  if (!isValidCardId(id)) throw new RangeError(`Invalid card id ${id}`);
  if (id >= NORMAL_CARDS) return { id, joker: true, suit: null, rank: null };
  const x = id % 52;
  return { id, joker: false, suit: SUITS[Math.floor(x / 13)]!, rank: RANKS[x % 13]! };
}

export function isJoker(id: CardId): boolean {
  return id >= NORMAL_CARDS;
}

/** All 110 card IDs in order. */
export function fullDeck(): CardId[] {
  return Array.from({ length: CARD_COUNT }, (_, i) => i);
}

/** Point value of a card left in the hand (rulebook 8). */
export function playingCardValue(id: CardId): number {
  const c = cardOf(id);
  return cardValue(c.joker ? 'JOKER' : c.rank!);
}

/** Index of a rank in run order 2…A (A = 12; runs wrap A→2). */
export function rankIndex(rank: Rank): number {
  return RANKS.indexOf(rank);
}

/** The same card in the other deck has the same rank and suit. */
export function sameFace(a: CardId, b: CardId): boolean {
  if (isJoker(a) || isJoker(b)) return false;
  return a % 52 === b % 52;
}

/** Sorts a hand: by suit (♣ ♠ ♥ ♦) then rank, or by rank then suit; jokers last. */
export function sortHand(cards: readonly CardId[], by: 'suit' | 'rank' = 'suit'): CardId[] {
  const key = (id: CardId) => {
    if (isJoker(id)) return 10_000 + id;
    const c = cardOf(id);
    const s = SUITS.indexOf(c.suit!);
    const r = rankIndex(c.rank!);
    return by === 'suit' ? s * 100 + r : r * 10 + s;
  };
  return [...cards].sort((a, b) => key(a) - key(b) || a - b);
}
