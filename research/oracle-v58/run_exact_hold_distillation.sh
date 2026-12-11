#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS \
  -DORACLE_STOP_VALUES -DORACLE_WHOLE_TURN_SCORE_VALUES ../oracle-v47/exact_reachable.cpp -o "$tmp/solver"
node distill-hold-data.mjs "$tmp/solver" "$tmp"
OPENBLAS_NUM_THREADS=1 python3 distill-hold-fit.py "$tmp"
