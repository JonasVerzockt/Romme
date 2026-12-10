#!/bin/sh
# Measures a network against "hard" in mirrored games (duel.ts), in parallel processes.
#
# Usage: training/duel.sh <weights.json> <name> [processes] [deals] [ms per decision] [laps] [tables]
# Writes training/data/duel-<name>-<i>.log and the summary training/data/result-<name>.json.
# Bots in the app think for about 1500 ms, on the server for 80 ms.
# laps: how far the expert plays on before asking the network (default 1; "hard" plays 5).
# tables: the expert's limit of imagined tables per decision (default 160, the limit of "hard").
set -e
here=$(cd "$(dirname "$0")" && pwd)
weights=${1:?weights.json}
name=${2:?name}
procs=${3:-4}
deals=${4:-100}
ms=${5:-80}
laps=${6:-1}
tables=${7:-160}
data="$here/data"
mkdir -p "$data"

"$here/run.sh" duel "$weights" 0 0 >/dev/null # builds build/duel.cjs
per=$(((deals + procs - 1) / procs))
i=0
while [ "$i" -lt "$procs" ]; do
  nice -n 15 node "$here/build/duel.cjs" "$weights" $((i * per)) "$per" "$ms" "$laps" "$tables" >"$data/duel-$name-$i.log" 2>&1 &
  i=$((i + 1))
done
wait
# Each deal is played twice with the seats swapped; the pair is one measurement.
cat "$data"/duel-"$name"-*.log | grep '"mirror"' | node -e '
const deals = new Map();
let e = 0, h = 0, n = 0;
for (const l of require("fs").readFileSync(0, "utf8").trim().split("\n")) {
  const r = JSON.parse(l);
  e += r.expert; h += r.hard; n++;
  deals.set(r.seed, (deals.get(r.seed) ?? 0) + (r.expert - r.hard) / 2);
}
const d = [...deals.values()];
const mean = d.reduce((a, b) => a + b, 0) / d.length;
const se = Math.sqrt(d.reduce((a, b) => a + (b - mean) ** 2, 0) / (d.length - 1) / d.length);
console.log(JSON.stringify({
  name: process.argv[1], ms: +process.argv[2], laps: +process.argv[3], tables: +process.argv[4], games: n,
  expertPerGame: +(e / n).toFixed(1), hardPerGame: +(h / n).toFixed(1), change: ((e - h) / h * 100).toFixed(1) + " %",
  perGame: +mean.toFixed(1), ci95: [+(mean - 1.96 * se).toFixed(1), +(mean + 1.96 * se).toFixed(1)], t: +(mean / se).toFixed(2),
  dealsBetter: d.filter((x) => x < 0).length + " / " + d.length,
}));
' "$name" "$ms" "$laps" "$tables" | tee "$data/result-$name.json"
