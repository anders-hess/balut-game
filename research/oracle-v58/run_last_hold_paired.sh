#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER ../oracle-v47/exact_reachable.cpp -o "$tmp/solver"
started=$(date +%s%3N)
pids=()
for first in 680000 680008 680016 680024 680032 680040; do
  node last-hold-paired.mjs "$tmp/solver" "$first" 8 > "$tmp/$first.json" &
  pids+=("$!")
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
elapsed=$(( $(date +%s%3N) - started ))
node last-hold-paired.mjs --merge "$elapsed" "$tmp"/680*.json
