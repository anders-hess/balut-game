#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
opts=(-O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER -DORACLE_RESEARCH_DEEP_BATCH -DORACLE_COMPACT_REWARD_STATE -DORACLE_HOLD_LATTICE -DORACLE_BEFORE_ROLL -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE)
g++ "${opts[@]}" exact-boundary-batch.cpp -o "$tmp/batch" &
p1=$!
g++ "${opts[@]}" ../oracle-v47/exact_reachable.cpp -o "$tmp/single" &
p2=$!
wait "$p1"; wait "$p2"
pids=()
for i in {0..7}; do
  node midgame-choice25-three-replication.mjs run "$tmp/single" "$tmp/batch" "$((i*1024))" "$(((i+1)*1024))" > "$tmp/shard.$i" &
  pids+=("$!")
done
for p in "${pids[@]}"; do wait "$p"; done
files=$(printf '%s,' "$tmp"/shard.?)
node midgame-choice25-three-replication.mjs report "${files%,}"
