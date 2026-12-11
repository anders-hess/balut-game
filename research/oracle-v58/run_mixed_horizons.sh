#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS \
  -DORACLE_STOP_VALUES -DORACLE_WHOLE_TURN_SCORE_VALUES ../oracle-v47/exact_reachable.cpp -o "$tmp/solver"
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_BEFORE_ROLL -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE exact-boundary-batch.cpp -o "$tmp/batch"
for split in mixedFive mixedEight matched; do
  node distill-hold-data.mjs "$tmp/solver" "$tmp" "$split" "$tmp/batch"
done
OPENBLAS_NUM_THREADS=1 python3 mixed-horizons.py "$tmp" fit
node distill-hold-data.mjs "$tmp/solver" "$tmp" blind "$tmp/batch"
OPENBLAS_NUM_THREADS=1 python3 mixed-horizons.py "$tmp" evaluate
