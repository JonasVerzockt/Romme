import { TOTAL_CARDS } from './cards';

/**
 * Player count rules (rulebook section 1 and 2).
 */
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const MAX_RECOMMENDED_PLAYERS = 6;
export const HAND_SIZE = 12;

export interface PlayerCountInfo {
  allowed: boolean;
  recommended: boolean;
  /** Cards dealt: n × 12 + 1 (the starting player gets 13). */
  dealt: number;
  /** Cards left in the draw pile after dealing. */
  drawPileLeft: number;
}

export function playerCountInfo(n: number): PlayerCountInfo {
  const dealt = n * HAND_SIZE + 1;
  return {
    allowed: Number.isInteger(n) && n >= MIN_PLAYERS && n <= MAX_PLAYERS,
    recommended: n >= MIN_PLAYERS && n <= MAX_RECOMMENDED_PLAYERS,
    dealt,
    drawPileLeft: TOTAL_CARDS - dealt,
  };
}
