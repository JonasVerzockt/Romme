/**
 * Expert level, step 3: is the network an improvement? Mirrored games at 4 seats, two expert
 * and two hard bots, each deal played twice with the seats swapped, same thinking time per
 * decision. Fewer points = better.
 *
 * Usage: training/run.sh duel <weights.json> <first seed> <deals> [ms per decision] [laps] [tables]
 * laps: how far the expert plays on before asking the network (default 1).
 * tables: the expert's limit of imagined tables per decision (default 160, as for "hard"); the
 * expert needs less time per table, so a higher limit lets it use the same thinking time.
 * Prints one JSON line per game and a summary at the end.
 */
import { readFileSync } from 'node:fs';
import {
  botDraw,
  botTurn,
  draw,
  finishRound,
  newPlayGame,
  playStandings,
  playTurn,
  seededRandom,
  setBotThinking,
  valueNet,
  type PlayGame,
} from '../packages/core/src/play';

const [weightsPath, firstSeed, deals, ms, laps, tables] = process.argv.slice(2);
if (!weightsPath) throw new Error('usage: run.sh duel <weights.json> <first seed> <deals> [ms] [laps] [tables]');
const leaf = valueNet(JSON.parse(readFileSync(weightsPath, 'utf8')));
const base = { maxMs: Number(ms ?? 80), minSamples: 4, maxSamples: 160 };
const expert = { ...base, maxSamples: Number(tables ?? base.maxSamples), leafValue: leaf, playOnLaps: Number(laps ?? 1) };
const hard = { ...base, leafValue: undefined, playOnLaps: undefined };

let sumExpert = 0;
let sumHard = 0;
let games = 0;
for (let s = Number(firstSeed ?? 0); s < Number(firstSeed ?? 0) + Number(deals ?? 10); s++) {
  for (const mirror of [false, true]) {
    const rng = seededRandom(9_000_000 + s);
    const isExpert = (seat: number) => (seat % 2 === 0) !== mirror;
    let g: PlayGame = newPlayGame(
      {
        id: 'g',
        now: '2026-01-01T00:00:00Z',
        players: [0, 1, 2, 3].map((i) => ({ id: 'p' + i, name: 'b', bot: 'hard' as const })),
        firstDealer: s % 4,
        options: {},
      },
      rng,
    );
    while (!g.finished) {
      const r = g.round!;
      if (r.phase === 'over') {
        g = finishRound(g, rng);
        continue;
      }
      setBotThinking(isExpert(r.current) ? expert : hard);
      const p = g.players[r.current]!;
      if (r.phase === 'draw') g = draw(g, p.id, botDraw(g, p.id, rng), rng);
      else g = playTurn(g, p.id, botTurn(g, p.id, rng));
    }
    let e = 0;
    let h = 0;
    for (const st of playStandings(g)) {
      const seat = g.players.findIndex((p) => p.id === st.playerId);
      if (isExpert(seat)) e += st.total;
      else h += st.total;
    }
    sumExpert += e;
    sumHard += h;
    games++;
    console.log(JSON.stringify({ seed: s, mirror, expert: e, hard: h }));
  }
}
console.log(
  JSON.stringify({ games, expertPerGame: +(sumExpert / games).toFixed(1), hardPerGame: +(sumHard / games).toFixed(1), change: `${(((sumExpert - sumHard) / sumHard) * 100).toFixed(1)} %` }),
);
