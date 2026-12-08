#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
base=(-O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER -DORACLE_COMPACT_REWARD_STATE -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE)
source=../oracle-v47/exact_reachable.cpp
g++ "${base[@]}" "$source" -o "$tmp/ordinary"
g++ "${base[@]}" -DORACLE_WHOLE_TURN_PLAN -DORACLE_STOP_VALUES -DORACLE_WHOLE_TURN_SCORE_VALUES "$source" -o "$tmp/extra"
node eight-turn-impact-checks.mjs "$tmp/ordinary" "$tmp/extra"
