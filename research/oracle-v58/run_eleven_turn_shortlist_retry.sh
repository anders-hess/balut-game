#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_ELEVEN_INTEGER -DORACLE_HOLD_LATTICE ../oracle-v47/exact_reachable.cpp -o "$tmp/lattice"
n=$(node --input-type=module -e 'import {readFileSync} from "node:fs"; console.log(JSON.parse(readFileSync("eleven-turn-shortlist-results.json")).rows.filter(r=>!r.assessment).length)')
pids=()
paths=()
for ((i=0;i<n;++i)); do
  paths+=("$tmp/$i.json")
  node eleven-turn-shortlist.mjs --retry "$tmp/lattice" "$i" > "$tmp/$i.json" &
  pids+=("$!")
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node eleven-turn-shortlist.mjs --retry-merge "${paths[@]}"
