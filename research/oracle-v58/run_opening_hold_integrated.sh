#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_HOLD_LATTICE -DORACLE_BEFORE_ROLL ../oracle-v47/exact_reachable.cpp -o "$tmp/lattice"
pids=()
paths=()
for offset in 0 6 12 18 24 30 36 42; do
  p="$tmp/$offset.json"
  paths+=("$p")
  node opening-hold-integrated.mjs "$tmp/lattice" "$offset" > "$p" &
  pids+=("$!")
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node opening-hold-integrated.mjs --merge "${paths[@]}"
