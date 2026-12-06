/**
 * 4.2.0: a computer opponent thinks here, away from the screen, so the app stays smooth while
 * the hard level uses the pause between two steps for thinking ahead.
 */
import { play } from '@romme/core';

export interface BotJob {
  id: number;
  game: play.PlayGame;
  playerId: string;
  /** Time budget for thinking ahead in milliseconds. */
  maxMs: number;
}
export type BotAnswer =
  | { id: number; draw: 'pile' | 'discard' }
  | { id: number; turn: play.TurnInput }
  | { id: number; error: string };

self.onmessage = (e: MessageEvent<BotJob>) => {
  const { id, game, playerId, maxMs } = e.data;
  try {
    play.setBotThinking({ maxMs });
    const answer: BotAnswer =
      game.round?.phase === 'draw'
        ? { id, draw: play.botDraw(game, playerId, play.secureRandom) }
        : { id, turn: play.botTurn(game, playerId, play.secureRandom) };
    self.postMessage(answer);
  } catch (err) {
    self.postMessage({ id, error: String(err) } satisfies BotAnswer);
  }
};
