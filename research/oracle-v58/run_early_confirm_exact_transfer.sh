#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_HOLD_LATTICE -DORACLE_BEFORE_ROLL ../oracle-v47/exact_reachable.cpp -o "$tmp/lattice"
n=27
block=3
if [[ "${ORACLE_EARLY_LARGE:-0}" == 1 ]]; then
  n=$(node -p "require('./early-confirm-exact-games-large.json').summary.changes")
  block=$(((n + 7) / 8))
fi
pids=()
paths=()
for ((i=0;i<n;i+=block)); do
  indices=()
  for ((j=i;j<i+block&&j<n;++j)); do indices+=("$j"); done
  p="$tmp/$i.json"
  paths+=("$p")
  node early-confirm-exact-transfer.mjs "$tmp/lattice" "${indices[@]}" > "$p" &
  pids+=("$!")
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node early-confirm-exact-transfer.mjs --merge "${paths[@]}"
