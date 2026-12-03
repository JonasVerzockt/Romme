import { play } from '@romme/core';
import { RANKS, SUITS, type Rank, type Suit } from '@romme/core';
import { describe, expect, it } from 'vitest';
import { layoffItems, meldItems } from './placement';
import type { AppState } from './state.svelte';

const app = { lang: 'de', t: (key: string) => ({ 'play.kindRun': 'Folge', 'play.kindSet': 'Satz', 'play.placeStart': 'Vorne', 'play.placeEnd': 'Hinten' })[key] ?? key } as unknown as AppState;
const c = (rank: Rank, suit: Suit) => SUITS.indexOf(suit) * 13 + RANKS.indexOf(rank);
const rules = { limitedRunLength: false };

describe('captions of the placement dialog', () => {
  it('names the kind and the range, with German picture card letters', () => {
    const items = meldItems(app, play.meldOptions([c('Q', 'hearts'), c('K', 'hearts'), 104], rules));
    expect(items.map((i) => i.caption)).toEqual(['Folge B♥ – K♥', 'Folge D♥ – A♥']);
  });

  it('lists the suits of a set', () => {
    const items = meldItems(app, play.meldOptions([c('8', 'clubs'), c('8', 'spades'), 104], rules));
    expect(items.map((i) => i.caption)).toEqual(['Satz 8: ♣ ♠ ♥', 'Satz 8: ♣ ♠ ♦']);
  });

  it('says start or end for a lay-off', () => {
    const meld = play.buildMeld('m', 'a', { kind: 'run', cards: [c('5', 'hearts'), c('6', 'hearts'), c('7', 'hearts')] }, rules).meld;
    const items = layoffItems(app, meld, play.layoffOptions(meld, [104], rules));
    expect(items.map((i) => i.caption).sort()).toEqual(['Hinten 8♥', 'Vorne 4♥']);
  });
});
