/**
 * Expert level: how fast is thinking ahead? Times the hard level and the expert level on the
 * same positions with a fixed number of imagined tables, so the result is the time per imagined
 * table. From that follows how many tables fit into a time budget (the app gives bots about
 * 1500 ms, the server 80 ms; at most 160 tables either way).
 *
 * Usage: training/run.sh speed [weights.json|-] [positions]
 * Without weights (or "-"), random weights of the right size are used: the time does not depend
 * on their values.
 */
import { readFileSync } from 'node:fs';
import {
  botDraw,
  botTurn,
  draw,
  features,
  FEATURE_COUNT,
  FEATURE_VERSION,
  finishRound,
  mlp,
  newPlayGame,
  playTurn,
  seededRandom,
  setBotThinking,
  valueNet,
  type PlayGame,
  type ValueNetWeights,
} from '../packages/core/src/play';

const [weightsPath, positionCount] = process.argv.slice(2);
const wanted = Number(positionCount ?? 60);
const rnd = seededRandom(1);
const layer = (inputs: number, outputs: number) => ({
  w: Array.from({ length: outputs }, () => Array.from({ length: inputs }, () => rnd.int(2000) / 10000 - 0.1)),
  b: Array.from({ length: outputs }, () => 0),
});
const weights: ValueNetWeights =
  weightsPath && weightsPath !== '-'
    ? JSON.parse(readFileSync(weightsPath, 'utf8'))
    : { featureVersion: FEATURE_VERSION, yScale: 100, layers: [layer(FEATURE_COUNT, 32), layer(32, 32), layer(32, 1)] };

// Positions: tables after a draw, taken from quick games (no thinking ahead).
setBotThinking({ maxMs: 0, minSamples: 0, maxSamples: 0 });
const positions: { game: PlayGame; playerId: string }[] = [];
for (let s = 0; positions.length < wanted; s++) {
  const rng = seededRandom(5_000_000 + s);
  let g = newPlayGame(
    {
      id: 'g',
      now: '2026-01-01T00:00:00Z',
      players: [0, 1, 2, 3].map((i) => ({ id: 'p' + i, name: 'b', bot: 'hard' as const })),
      firstDealer: s % 4,
      options: {},
    },
    rng,
  );
  let turn = 0;
  while (!g.finished && positions.length < wanted) {
    const r = g.round!;
    if (r.phase === 'over') {
      g = finishRound(g, rng);
      continue;
    }
    const p = g.players[r.current]!;
    if (r.phase === 'draw') {
      g = draw(g, p.id, botDraw(g, p.id, rng), rng);
      if (++turn % 5 === 0) positions.push({ game: g, playerId: p.id });
    } else g = playTurn(g, p.id, botTurn(g, p.id, rng));
  }
}

const TABLES = 16;
const clock = () => performance.now();
function timePerTable(extra: { leafValue?: (g: PlayGame, id: string) => number; playOnLaps?: number }): number {
  setBotThinking({ maxMs: 0, minSamples: TABLES, maxSamples: TABLES, leafValue: undefined, playOnLaps: undefined, ...extra });
  const start = clock();
  positions.forEach((pos, i) => botTurn(pos.game, pos.playerId, seededRandom(i)));
  return (clock() - start) / (positions.length * TABLES);
}

const net = valueNet(weights);
let leafCalls = 0;
const counted = (g: PlayGame, id: string) => (leafCalls++, net(g, id));
timePerTable({ leafValue: net, playOnLaps: 1 }); // warm-up
const hard = timePerTable({});
const expert = timePerTable({ leafValue: counted, playOnLaps: 1 });

// The network alone: features vs. the multilayer perceptron.
const f = mlp(weights);
const xs = positions.map((p) => features(p.game, p.playerId));
const reps = 200;
let t = clock();
for (let k = 0; k < reps; k++) for (const p of positions) features(p.game, p.playerId);
const featureUs = ((clock() - t) / (reps * positions.length)) * 1000;
t = clock();
for (let k = 0; k < reps; k++) for (const x of xs) f(x);
const mlpUs = ((clock() - t) / (reps * xs.length)) * 1000;

const fit = (ms: number, perTable: number) => Math.min(160, Math.max(4, Math.floor(ms / perTable)));
console.log(
  JSON.stringify({
    featureVersion: weights.featureVersion,
    inputs: FEATURE_COUNT,
    positions: positions.length,
    msPerTable: { hard: +hard.toFixed(3), expert: +expert.toFixed(3) },
    tablesIn80ms: { hard: fit(80, hard), expert: fit(80, expert) },
    tablesIn1500ms: { hard: fit(1500, hard), expert: fit(1500, expert) },
    network: {
      featuresMicroseconds: +featureUs.toFixed(1),
      mlpMicroseconds: +mlpUs.toFixed(1),
      evaluationsPerTable: +(leafCalls / (positions.length * TABLES)).toFixed(1),
    },
  }),
);
