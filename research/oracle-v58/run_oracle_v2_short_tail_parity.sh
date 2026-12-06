#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS ../oracle-v47/exact_reachable.cpp -o "$tmp/lattice"
pids=()
paths=()
offsets=$(node oracle-v2-short-tail-parity.mjs --offsets)
for offset in $offsets; do
  p="$tmp/$offset.json"
  paths+=("$p")
  node oracle-v2-short-tail-parity.mjs "$tmp/lattice" "$offset" > "$p" &
  pids+=("$!")
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node oracle-v2-short-tail-parity.mjs --merge "${paths[@]}"
