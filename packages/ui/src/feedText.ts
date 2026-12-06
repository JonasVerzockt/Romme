/**
 * 4.3.0: texts for the move history and the summary of going out, shared by the local game and
 * online tables.
 */
import { play, type Suit } from '@romme/core';
import type { MessageKey } from '@romme/i18n';

type T = (key: MessageKey, params?: Record<string, string | number>) => string;

const SYMBOL: Record<Suit, string> = { clubs: '♣', spades: '♠', hearts: '♥', diamonds: '♦' };
const FACE_DE: Record<string, string> = { J: 'B', Q: 'D', K: 'K', A: 'A' };

/** A card in short form like the card corner, e.g. "7♥", "D♠" (German) or "★". */
export function cardShort(card: play.CardId, lang: string): string {
  const c = play.cardOf(card);
  if (c.joker) return '★';
  const rank = lang === 'de' ? (FACE_DE[c.rank!] ?? c.rank!) : c.rank!;
  return `${rank}${SYMBOL[c.suit!]}`;
}

/** What a player did in a turn, e.g. "2 Kombinationen gelegt, 3 Karten angelegt, 7♥ abgeworfen". */
export function turnParts(e: Extract<play.FeedEntry, { t: 'turn' }>, t: T, lang: string): string {
  const parts: string[] = [];
  const count = (n: number, one: MessageKey, many: MessageKey) => {
    if (n) parts.push(t(n === 1 ? one : many, { n }));
  };
  count(e.melds.length, 'feed.meld', 'feed.melds');
  count(e.layoffs.length, 'feed.layoff', 'feed.layoffs');
  count(e.swaps, 'feed.swap', 'feed.swaps');
  parts.push(t('feed.discard', { card: cardShort(e.discard, lang) }));
  return parts.join(', ');
}

/** One line of the move history. */
export function feedLine(e: play.FeedEntry, name: (id: string) => string, t: T, lang: string): string {
  if (e.t === 'draw') {
    return e.from === 'pile'
      ? t('feed.drewPile', { name: name(e.player) })
      : t('feed.tookDiscard', { name: name(e.player), card: cardShort(e.card, lang) });
  }
  const key: MessageKey = e.wentOut ? 'feed.wentOut' : e.cameOut ? 'feed.cameOut' : 'feed.turn';
  return t(key, { name: name(e.player), what: turnParts(e, t, lang) });
}

/** The turn with which the round was won (the last turn entry, if it went out). */
export function goingOutTurn(feed: readonly play.FeedEntry[] | undefined): Extract<play.FeedEntry, { t: 'turn' }> | null {
  const last = [...(feed ?? [])].reverse().find((e) => e.t === 'turn');
  return last && last.t === 'turn' && last.wentOut ? last : null;
}

/** Cards laid in that turn (new combinations and lay-offs), to highlight on the table. */
export function laidCards(e: Extract<play.FeedEntry, { t: 'turn' }> | null): Set<play.CardId> {
  return new Set(e ? [...e.melds.flat(), ...e.layoffs] : []);
}

/** The draw of the player whose turn it is now, if it is the last move. */
export function currentDraw(feed: readonly play.FeedEntry[] | undefined, current: string | null | undefined): Extract<play.FeedEntry, { t: 'draw' }> | null {
  const last = feed?.at(-1);
  return last && last.t === 'draw' && last.player === current ? last : null;
}
