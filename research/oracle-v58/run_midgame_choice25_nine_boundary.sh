#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER \
  -DORACLE_RESEARCH_DEEP_BATCH -DORACLE_COMPACT_REWARD_STATE -DORACLE_HOLD_LATTICE \
  -DORACLE_BEFORE_ROLL -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE \
  exact-boundary-batch.cpp -o "$tmp/batch"
pids=()
for i in {0..7}; do
  node midgame-choice25-nine-boundary.mjs run "$tmp/batch" "$((i*63))" "$(((i+1)*63))" > "$tmp/shard.$i" &
  pids+=("$!")
done
for p in "${pids[@]}"; do wait "$p"; done
files=$(printf '%s,' "$tmp"/shard.?)
node midgame-choice25-nine-boundary.mjs report "${files%,}"
