#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_ELEVEN_INTEGER -DORACLE_HOLD_LATTICE ../oracle-v47/exact_reachable.cpp -o "$tmp/lattice"
pids=()
paths=()
for i in 0 3 6 9; do
  paths+=("$tmp/$i.json")
  node eleven-turn-shortlist.mjs "$tmp/lattice" "$i" "$((i+1))" "$((i+2))" > "$tmp/$i.json" &
  pids+=("$!")
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node eleven-turn-shortlist.mjs --merge "${paths[@]}"
