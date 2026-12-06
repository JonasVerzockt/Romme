/**
 * 4.2.0: lets a computer opponent decide in a web worker. Without workers (or if the worker
 * fails) the decision is made here, with the short thinking time of earlier versions.
 */
import { play } from '@romme/core';
import type { BotAnswer, BotJob } from './botWorker';

export type BotDecision = { draw: 'pile' | 'discard' } | { turn: play.TurnInput };

let worker: Worker | null | undefined;
let nextId = 1;
const waiting = new Map<number, (a: BotAnswer) => void>();

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('./botWorker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<BotAnswer>) => {
      waiting.get(e.data.id)?.(e.data);
      waiting.delete(e.data.id);
    };
    worker.onerror = () => {
      for (const done of waiting.values()) done({ id: 0, error: 'worker' });
      waiting.clear();
      worker?.terminate();
      worker = null;
    };
  } catch {
    worker = null;
  }
  return worker;
}

function decideHere(game: play.PlayGame, playerId: string): BotDecision {
  play.setBotThinking({ maxMs: 250 });
  return game.round?.phase === 'draw'
    ? { draw: play.botDraw(game, playerId, play.secureRandom) }
    : { turn: play.botTurn(game, playerId, play.secureRandom) };
}

/** The bot's next step (draw, or lay down and discard), thinking for at most `maxMs`. */
export async function decideBot(game: play.PlayGame, playerId: string, maxMs: number): Promise<BotDecision> {
  const w = getWorker();
  if (w) {
    const id = nextId++;
    const answer = await new Promise<BotAnswer>((resolve) => {
      waiting.set(id, resolve);
      // Plain data only: a copy of the game without Svelte's proxies.
      w.postMessage({ id, game: JSON.parse(JSON.stringify(game)) as play.PlayGame, playerId, maxMs } satisfies BotJob);
    });
    if ('draw' in answer) return { draw: answer.draw };
    if ('turn' in answer) return { turn: answer.turn };
  }
  return decideHere(game, playerId);
}
