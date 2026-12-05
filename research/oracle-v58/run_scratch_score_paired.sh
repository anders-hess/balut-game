#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER ../oracle-v47/exact_reachable.cpp -o "$tmp/solver"
started=$(date +%s%3N)
pids=()
for first in 650000 650008 650016 650024 650032 650040; do
  node scratch-score-paired.mjs "$tmp/solver" "$first" 8 > "$tmp/$first.json" &
  pids+=("$!")
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
elapsed=$(( $(date +%s%3N) - started ))
node scratch-score-paired.mjs --merge "$elapsed" "$tmp"/650*.json
