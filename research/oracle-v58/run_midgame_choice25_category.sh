#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
program=midgame-choice25-category.mjs
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER \
  -DORACLE_RESEARCH_DEEP_BATCH -DORACLE_COMPACT_REWARD_STATE -DORACLE_HOLD_LATTICE \
  -DORACLE_BEFORE_ROLL -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE \
  exact-boundary-batch.cpp -o "$tmp/batch"
pids=()
for i in {0..3}; do
  node "$program" scan "$((i*256))" "$(((i+1)*256))" > "$tmp/scan.$i" &
  pids+=("$!")
done
for p in "${pids[@]}"; do wait "$p"; done
cat "$tmp"/scan.? > "$tmp/scan"
lines=$(wc -l < "$tmp/scan")
chunk=$(((lines+3)/4))
pids=()
for i in {0..3}; do
  node "$program" audit "$tmp/batch" "$tmp/scan" "$((i*chunk))" "$(((i+1)*chunk))" > "$tmp/audit.$i" &
  pids+=("$!")
done
for p in "${pids[@]}"; do wait "$p"; done
cat "$tmp"/audit.? > "$tmp/audit"
node "$program" report "$tmp/scan" "$tmp/audit"
