#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
base=(-O3 -std=c++20 -DORACLE_COMPACT_REWARD_STATE -DORACLE_EXACT_INTEGER)
g++ "${base[@]}" -DORACLE_PACKED_STATE_KEY -DORACLE_FLAT_COUNT_KEYS ten-turn-state-count.cpp -o "$tmp/count"
g++ "${base[@]}" -DORACLE_ELEVEN_INTEGER -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE -DORACLE_STOP_VALUES -DORACLE_WHOLE_TURN_SCORE_VALUES ../oracle-v47/exact_reachable.cpp -o "$tmp/exact"
node scored-prefetch-count-width.mjs "$tmp/count" "$tmp/exact"
