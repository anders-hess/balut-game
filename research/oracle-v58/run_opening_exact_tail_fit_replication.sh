#!/usr/bin/env bash
# Primary: prior V1-trained whole-turn candidate vs V1 opening.
# Secondary: exact-tail-trained candidate vs V1 and vs prior candidate.
set -euo pipefail
export ORACLE_OPENING_REPLICATION=1
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
node opening-exact-tail-fit.mjs --archived-plan > "$tmp/plan.json"
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_HOLD_LATTICE -DORACLE_BEFORE_ROLL ../oracle-v47/exact_reachable.cpp -o "$tmp/lattice"
pids=()
paths=()
for offset in 0 40 80 120 160 200 240 280; do
  p="$tmp/test$offset.json"
  paths+=("$p")
  node opening-exact-tail-fit.mjs --test "$tmp/plan.json" "$tmp/lattice" "$offset" > "$p" &
  pids+=("$!")
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node opening-exact-tail-fit.mjs --merge "$tmp/plan.json" "${paths[@]}"
