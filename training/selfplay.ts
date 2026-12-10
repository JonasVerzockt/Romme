/**
 * Expert level, step 1: games of computer opponents against each other, recorded for training.
 *
 * After every turn the table is written from the view of every seat still playing: the features
 * (packages/core/src/play/valuenet.ts) and, once the round is over, how it ended for that seat
 * (average points of the others minus own points). Rows are 32-bit floats:
 * [features…, outcome, round number], so train.py can keep whole rounds together.
 *
 * Usage: training/run.sh selfplay <out.bin> <first seed> <games> [ms per decision] [weights.json]
 * With weights, the hard level thinks with the network (expert iteration: the next generation
 * learns from the better player).
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import {
  botDraw,
  botTurn,
  draw,
  features,
  FEATURE_COUNT,
  finishRound,
  newPlayGame,
  playTurn,
  scoreRound,
  seededRandom,
  setBotThinking,
  valueNet,
  type PlayGame,
} from '../packages/core/src/play';

const [out, firstSeed, games, ms, weightsPath] = process.argv.slice(2);
if (!out) throw new Error('usage: run.sh selfplay <out.bin> <first seed> <games> [ms] [weights.json]');
const start = Number(firstSeed ?? 0);
const count = Number(games ?? 10);
setBotThinking({ maxMs: Number(ms ?? 80), minSamples: 4, maxSamples: 160 });
if (weightsPath) setBotThinking({ leafValue: valueNet(JSON.parse(readFileSync(weightsPath, 'utf8'))), playOnLaps: 1 });

const ROW = FEATURE_COUNT + 2;
writeFileSync(out, new Uint8Array(0));
let rows = 0;

for (let s = start; s < start + count; s++) {
  const rng = seededRandom(7_000_000 + s);
  // 2–6 players, most often 3–4 as at real tables.
  const sizes = [2, 3, 3, 4, 4, 4, 5, 6];
  const n = sizes[rng.int(sizes.length)]!;
  let g: PlayGame = newPlayGame(
    {
      id: 'g',
      now: '2026-01-01T00:00:00Z',
      players: Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'b', bot: 'hard' as const })),
      firstDealer: rng.int(n),
      options: {},
    },
    rng,
  );
  let pending: { x: Float32Array; seat: string }[] = [];
  let roundNo = 0;
  while (!g.finished) {
    const r = g.round!;
    if (r.phase === 'over') {
      const points = scoreRound(g, r).points;
      const ids = Object.keys(points);
      const buf = new Float32Array(pending.length * ROW);
      pending.forEach((p, i) => {
        const others = ids.filter((id) => id !== p.seat).map((id) => points[id]!);
        const y = (others.length ? others.reduce((a, b) => a + b, 0) / others.length : 0) - (points[p.seat] ?? 0);
        buf.set(p.x, i * ROW);
        buf[i * ROW + FEATURE_COUNT] = y;
        buf[i * ROW + FEATURE_COUNT + 1] = s * 16 + roundNo;
      });
      appendFileSync(out, new Uint8Array(buf.buffer));
      rows += pending.length;
      pending = [];
      roundNo++;
      g = finishRound(g, rng);
      continue;
    }
    const p = g.players[r.current]!;
    if (r.phase === 'draw') g = draw(g, p.id, botDraw(g, p.id, rng), rng);
    else {
      g = playTurn(g, p.id, botTurn(g, p.id, rng));
      if (g.round!.phase !== 'over') {
        for (const q of g.players) if (q.leftInRound === undefined) pending.push({ x: features(g, q.id), seat: q.id });
      }
    }
  }
  console.log(JSON.stringify({ seed: s, players: n, rows }));
}
