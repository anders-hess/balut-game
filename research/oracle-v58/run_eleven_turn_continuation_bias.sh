#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
base=(-O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_RESEARCH_DEEP_BATCH -DORACLE_ELEVEN_INTEGER -DORACLE_COMPACT_REWARD_STATE -DORACLE_BEFORE_ROLL -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE)
g++ "${base[@]}" exact-boundary-batch.cpp -o "$tmp/batch"
g++ "${base[@]}" ../oracle-v47/exact_reachable.cpp -o "$tmp/cold"
node eleven-turn-continuation-bias.mjs "$tmp/batch" "$tmp/cold"
