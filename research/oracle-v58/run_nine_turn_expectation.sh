#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
base=(-O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER -DORACLE_COMPACT_REWARD_STATE -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE)
g++ "${base[@]}" -DORACLE_STOP_VALUES -DORACLE_WHOLE_TURN_SCORE_VALUES ../oracle-v47/exact_reachable.cpp -o "$tmp/root"
g++ "${base[@]}" -DORACLE_BEFORE_ROLL -DORACLE_RESEARCH_DEEP_BATCH exact-boundary-batch.cpp -o "$tmp/deep"
node nine-turn-expectation.mjs "$@" "$tmp/root" "$tmp/deep"
