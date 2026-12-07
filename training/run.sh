#!/bin/sh
# Builds a training script with esbuild and runs it with Node.
# Usage: training/run.sh selfplay|duel <arguments…>
set -e
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/.." && pwd)
name=$1
shift
mkdir -p "$here/build"
"$root/node_modules/.bin/esbuild" "$here/$name.ts" --bundle --platform=node --format=cjs --outfile="$here/build/$name.cjs" --log-level=error
exec node "$here/build/$name.cjs" "$@"
