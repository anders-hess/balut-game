#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
base=(-O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER -DORACLE_COMPACT_REWARD_STATE -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS -DORACLE_WHOLE_TURN_PLAN)
source=../oracle-v47/exact_reachable.cpp
g++ "${base[@]}" "$source" -o "$tmp/ordinary"
g++ "${base[@]}" -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE "$source" -o "$tmp/fast"
node eight-turn-plan-speed.mjs "$tmp/ordinary" "$tmp/fast"
