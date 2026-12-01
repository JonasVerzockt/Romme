import type { play } from '@romme/core';
import { slotLabel } from './meldSlots';
import type { AppState } from './state.svelte';

/** One arrangement the player can choose: the cards in order and what each stands for. */
export interface PlacementItem {
  cards: play.CardId[];
  faces: (play.Face | null)[];
  caption: string;
}

const SYMBOL = { clubs: '♣', spades: '♠', hearts: '♥', diamonds: '♦' } as const;

const label = (f: play.Face, lang: string) => slotLabel({ free: f.suit, rank: f.rank }, lang);

/** "4♥ – 7♥" for runs, "8: ♣ ♠ ♥" for sets. */
function range(kind: play.MeldKind, faces: (play.Face | null)[], lang: string): string {
  const real = faces.filter((f): f is play.Face => !!f);
  if (real.length === 0) return '';
  if (kind === 'set') {
    const rank = slotLabel({ free: 'clubs', rank: real[0]!.rank }, lang).slice(0, -1);
    return `${rank}: ${real.map((f) => SYMBOL[f.suit]).join(' ')}`;
  }
  if (real.length === 1) return label(real[0]!, lang);
  return `${label(real[0]!, lang)} – ${label(real[real.length - 1]!, lang)}`;
}

/** The ways to lay selected cards as a new combination, with a caption each. */
export function meldItems(app: AppState, options: play.MeldOption[]): PlacementItem[] {
  return options.map((o) => ({
    cards: o.cards,
    faces: o.faces,
    caption: `${app.t(o.kind === 'run' ? 'play.kindRun' : 'play.kindSet')} ${range(o.kind, o.faces, app.lang)}`,
  }));
}

/** The ways to lay cards off on a combination (at the start or end of a run, suit of a joker in a set). */
export function layoffItems(app: AppState, meld: play.Meld, options: play.LayoffOption[]): PlacementItem[] {
  return options.map((o) => {
    const where =
      meld.kind === 'run' ? app.t(o.atStart ? 'play.placeStart' : 'play.placeEnd') : app.t('play.kindSet');
    return { cards: o.cards, faces: o.faces, caption: `${where} ${range(meld.kind, o.faces, app.lang)}` };
  });
}
