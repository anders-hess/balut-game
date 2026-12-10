#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_COMPACT_REWARD_STATE -DORACLE_EXACT_INTEGER -DORACLE_ELEVEN_INTEGER -DORACLE_STOP_VALUES -DORACLE_WHOLE_TURN_SCORE_VALUES -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE ../oracle-v47/exact_reachable.cpp -o "$tmp/root"
node eleven-turn-choice-opportunity.mjs "$tmp/root"
