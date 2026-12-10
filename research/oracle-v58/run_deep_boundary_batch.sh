#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
opts=(-O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER -DORACLE_RESEARCH_DEEP_BATCH -DORACLE_COMPACT_REWARD_STATE -DORACLE_HOLD_LATTICE -DORACLE_BEFORE_ROLL -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE)
g++ "${opts[@]}" exact-boundary-batch.cpp -o "$tmp/batch"
g++ "${opts[@]}" ../oracle-v47/exact_reachable.cpp -o "$tmp/single"
node deep-boundary-batch.mjs "$tmp/batch" "$tmp/single"
