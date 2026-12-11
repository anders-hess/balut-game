#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER -DORACLE_RESEARCH_DEEP_BATCH -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_BEFORE_ROLL -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE exact-boundary-batch.cpp -o "$tmp/batch" &
p1=$!
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS \
  ../oracle-v47/exact_reachable.cpp -o "$tmp/native" &
p2=$!
wait "$p1"; wait "$p2"
checkpoints="${CHECKPOINTS:-$tmp}"
mkdir -p "$checkpoints"
pids=()
for offset in 0 16 32 48 64 80 96 112; do
  node integrated-v1-paired.mjs "$tmp/native" "$tmp/batch" "$offset" 16 replication > "$checkpoints/$offset.jsonl" &
  pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done
cat "$checkpoints/"{0,16,32,48,64,80,96,112}.jsonl
