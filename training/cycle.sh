#!/bin/sh
# One round of expert iteration: record games, train the network, measure it against "hard".
#
# Usage: training/cycle.sh <generation> [processes] [games per process] [ms per decision] [deals for the duel]
# Generation 0 records games of the hard level; generation N (N > 0) lets the network of
# generation N-1 think along. The network is trained on the last three generations.
# Everything goes to training/data/ (not in git). Runs with low priority (nice).
set -e
here=$(cd "$(dirname "$0")" && pwd)
gen=${1:?generation}
procs=${2:-4}
games=${3:-50}
ms=${4:-80}
deals=${5:-40}
data="$here/data"
mkdir -p "$data"
py=${PYTHON:-python3}

prev=""
if [ "$gen" -gt 0 ]; then prev="$data/weights-$((gen - 1)).json"; fi

"$here/run.sh" selfplay "$data/check.bin" 0 0 >/dev/null # builds build/selfplay.cjs
i=0
while [ "$i" -lt "$procs" ]; do
  nice -n 15 node "$here/build/selfplay.cjs" "$data/gen$gen-$i.bin" $((gen * 1000000 + i * 10000)) "$games" "$ms" $prev >"$data/gen$gen-$i.log" 2>&1 &
  i=$((i + 1))
done
wait
rm -f "$data/check.bin"

files=""
for g in $((gen - 2)) $((gen - 1)) "$gen"; do
  if [ "$g" -ge 0 ]; then files="$files $(ls "$data"/gen"$g"-*.bin)"; fi
done
# shellcheck disable=SC2086
nice -n 15 "$py" -I "$here/train.py" "$data/weights-$gen.json" $files --threads "$procs" 2>"$data/train-$gen.log"
tail -n 1 "$data/train-$gen.log"

"$here/run.sh" duel "$data/weights-$gen.json" 0 0 >/dev/null # builds build/duel.cjs
per=$(((deals + procs - 1) / procs))
i=0
while [ "$i" -lt "$procs" ]; do
  nice -n 15 node "$here/build/duel.cjs" "$data/weights-$gen.json" $((i * per)) "$per" "$ms" >"$data/duel-$gen-$i.log" 2>&1 &
  i=$((i + 1))
done
wait
cat "$data"/duel-"$gen"-*.log | grep '"mirror"' | node -e '
let e = 0, h = 0, n = 0;
for (const l of require("fs").readFileSync(0, "utf8").trim().split("\n")) { const r = JSON.parse(l); e += r.expert; h += r.hard; n++; }
console.log(JSON.stringify({ generation: '"$gen"', games: n, expertPerGame: +(e / n).toFixed(1), hardPerGame: +(h / n).toFixed(1), change: ((e - h) / h * 100).toFixed(1) + " %" }));
' | tee "$data/result-$gen.json"
