#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
split=${1:?pass train or test}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_BEFORE_ROLL -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE exact-boundary-batch.cpp -o "$tmp/batch"
pids=()
for i in 0 1 2 3 4 5 6 7; do
  node direct-midgame-afterstate.mjs "$tmp/batch" "$split" "$((i*8))" "$(((i+1)*8))" > "$tmp/$i.jsonl" &
  pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done
cat "$tmp/"{0,1,2,3,4,5,6,7}.jsonl
