import type { MessageKey } from '@romme/i18n';
import type { AppState } from './state.svelte';

const KNOWN_ERRORS = new Set([
  'table_cards_left',
  'card_not_in_hand',
  'no_card_to_discard',
  'discard_pile_empty',
  'discard_draw_not_allowed',
  'joker_pickup_not_allowed',
  'unknown_meld',
]);

/** A readable "not allowed" message for a turn error code (unknown codes are shown as such). */
export function turnErrorText(app: AppState, code: string): string {
  return app.t('play.notAllowed', {
    reason: KNOWN_ERRORS.has(code) ? app.t(`turnError.${code}` as MessageKey) : app.t('turnError.other', { code }),
  });
}
