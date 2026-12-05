#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_HOLD_LATTICE -DORACLE_BEFORE_ROLL ../oracle-v47/exact_reachable.cpp -o "$tmp/lattice"
pids=()
paths=()
for seed in 840091 840146 840197 840313; do
  for part in 0 1; do
    p="$tmp/$seed-$part.json"
    paths+=("$p")
    node midgame-score-exact-refine.mjs "$tmp/lattice" "$seed" "$part" > "$p" &
    pids+=("$!")
  done
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node midgame-score-exact-refine.mjs --merge "${paths[@]}"
