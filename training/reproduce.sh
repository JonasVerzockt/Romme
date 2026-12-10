#!/bin/sh
# Trains the expert network again by the recipe of the one shipped with the server
# (server/src/live/expert-net.json, field "recipe"): self-play, training, duel against "hard".
#
# Usage: training/reproduce.sh            (in Docker: docker compose run --rm --entrypoint sh trainer -c training/reproduce.sh)
# The result is training/data/weights-<generation>.json with its measurement in result-<generation>.json.
# Thinking time is measured in milliseconds, so a faster or slower computer imagines more or fewer
# tables: the procedure is the same, the network similar but not identical.
# To use it on a server: ROMME_EXPERT_WEIGHTS=/path/to/weights.json (deploy/README.md).
set -e
here=$(cd "$(dirname "$0")" && pwd)
recipe="$here/../server/src/live/expert-net.json"
set -- $(node -e '
const r = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).recipe;
console.log(r.generation, r.selfplay.processes, r.selfplay.gamesPerProcess, r.selfplay.msPerDecision, r.duel.deals);
' "$recipe")
echo "Recipe: generation $1, $2 processes, $3 games each, $4 ms per decision, $5 deals in the duel"
if [ "$1" -gt 0 ]; then
  echo "This network was trained in generation $1: the generations before it are trained first." >&2
fi
gen=0
while [ "$gen" -le "$1" ]; do
  "$here/cycle.sh" "$gen" "$2" "$3" "$4" "$5"
  gen=$((gen + 1))
done
