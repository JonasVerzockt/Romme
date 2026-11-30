import { SUITS, type Suit, type play } from '@romme/core';

/** One position of a combination on the table: a card, or a free place in a set. */
export type MeldSlot = { card: play.CardId; index: number } | { free: Suit; rank: string };

/**
 * A set with fewer than 4 cards shows a free place for each missing suit, in suit order
 * ♣ ♠ ♥ ♦ – also when a joker lies outside (♣ ♠ joker-as-♦ leaves a place for ♥).
 * Runs, and melds whose faces are unknown, show just their cards.
 */
export function meldSlots(meld: play.Meld): MeldSlot[] {
  const cards: MeldSlot[] = meld.cards.map((card, index) => ({ card, index }));
  if (meld.kind !== 'set' || meld.cards.length >= 4 || meld.faces.some((f) => !f)) return cards;
  const rank = meld.faces[0]!.rank;
  const bySuit = new Map(meld.faces.map((f, index) => [f!.suit, index] as const));
  return SUITS.map((suit) => {
    const i = bySuit.get(suit);
    return i === undefined ? { free: suit, rank } : { card: meld.cards[i]!, index: i };
  });
}

const SYMBOL: Record<Suit, string> = { clubs: '♣', spades: '♠', hearts: '♥', diamonds: '♦' };
const FACE_DE: Record<string, string> = { J: 'B', Q: 'D', K: 'K', A: 'A' };

/** "7♥" for a free place (German letters for picture cards, like the cards themselves). */
export function slotLabel(slot: { free: Suit; rank: string }, lang = 'de'): string {
  return `${lang === 'de' ? (FACE_DE[slot.rank] ?? slot.rank) : slot.rank}${SYMBOL[slot.free]}`;
}

export function slotColor(suit: Suit, colors: 'classic' | 'four' = 'classic'): string {
  if (colors === 'four') {
    return { clubs: 'var(--card-clubs)', spades: 'var(--card-black)', hearts: 'var(--card-red)', diamonds: 'var(--card-diamonds)' }[suit];
  }
  return suit === 'hearts' || suit === 'diamonds' ? 'var(--card-red)' : 'var(--card-black)';
}
