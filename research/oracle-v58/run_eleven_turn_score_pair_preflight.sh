#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
base=(-O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE)
g++ "${base[@]}" -DORACLE_PACKED_STATE_KEY -DORACLE_FLAT_COUNT_KEYS ten-turn-state-count.cpp -o "$tmp/count"
g++ "${base[@]}" -DORACLE_EXTENDED_INTEGER -DORACLE_RESEARCH_DEEP_BATCH -DORACLE_BEFORE_ROLL -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE exact-boundary-batch.cpp -o "$tmp/batch"
node eleven-turn-score-pair-preflight.mjs "$tmp/count" "$tmp/batch"
