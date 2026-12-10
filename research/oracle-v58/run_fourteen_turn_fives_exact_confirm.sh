#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
solver="$tmp/solver"
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_HOLD_LATTICE -DORACLE_BEFORE_ROLL -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE \
  ../oracle-v47/exact_reachable.cpp -o "$solver"
node fourteen-turn-fives-exact-confirm.mjs --manifest > "$tmp/manifest.json"
export ORACLE_FIVES_CONFIRM_MANIFEST="$tmp/manifest.json"
offsets=$(node fourteen-turn-fives-exact-confirm.mjs --offsets)
batch=8
pids=()
paths=()
failed=0
for offset in $offsets; do
  p="$tmp/$offset.json"
  paths+=("$p")
  node fourteen-turn-fives-exact-confirm.mjs "$solver" "$offset" > "$p" &
  pids+=("$!")
  if ((${#pids[@]} == batch)); then
    for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
    pids=()
  fi
done
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node fourteen-turn-fives-exact-confirm.mjs --merge "${paths[@]}"
