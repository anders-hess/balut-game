#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_HOLD_LATTICE -DORACLE_BEFORE_ROLL ../oracle-v47/exact_reachable.cpp -o "$tmp/lattice"
n=$(node --input-type=module -e 'import {readFileSync} from "node:fs"; console.log(JSON.parse(readFileSync("midgame-score-confirm-results.json")).rows.filter(r=>r.chosen).length)')
pids=()
paths=()
for ((i=0;i<n;i+=3)); do
  indices=()
  for ((j=i;j<i+3&&j<n;++j)); do indices+=("$j"); done
  p="$tmp/$i.json"
  paths+=("$p")
  node midgame-confirm-exact-transfer.mjs "$tmp/lattice" "${indices[@]}" > "$p" &
  pids+=("$!")
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node midgame-confirm-exact-transfer.mjs --merge "${paths[@]}"
