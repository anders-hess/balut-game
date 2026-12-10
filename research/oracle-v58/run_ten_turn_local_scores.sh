#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
base=(-O3 -std=c++20 -DORACLE_COMPACT_REWARD_STATE -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE -DORACLE_STOP_VALUES -DORACLE_WHOLE_TURN_SCORE_VALUES)
src=../oracle-v47/exact_reachable.cpp
g++ "${base[@]}" "$src" -o "$tmp/ref"
g++ "${base[@]}" -DORACLE_LOCAL_SCORE_CANON "$src" -o "$tmp/fast"
g++ "${base[@]}" -DORACLE_LOCAL_SCORE_CANON -DORACLE_CHECK_LOCAL_SCORE_CANON "$src" -o "$tmp/check"
node ten-turn-local-scores.mjs "$tmp/ref" "$tmp/fast" "$tmp/check"
