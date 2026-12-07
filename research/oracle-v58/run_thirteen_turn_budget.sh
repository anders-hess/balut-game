#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
base=(-O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE -DORACLE_THIRTEEN_INTEGER -DORACLE_REPORT_PEAK_RSS)
fast=(-DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS)
source=../oracle-v47/exact_reachable.cpp
if [[ "${1:-}" == "--reference" ]]; then
  g++ "${base[@]}" "$source" -o "$tmp/base"
  offsets=$(node thirteen-turn-budget.mjs --reference-offsets)
  mer=--reference-merge
  prefix=(--reference "$tmp/base")
else
  g++ "${base[@]}" "${fast[@]}" "$source" -o "$tmp/base"
  g++ "${base[@]}" "${fast[@]}" -DORACLE_HOLD_MAX_LATTICE "$source" -o "$tmp/lattice"
  offsets=$(node thirteen-turn-budget.mjs --offsets)
  mer=--merge
  prefix=("$tmp/base" "$tmp/lattice")
fi
pids=() paths=()
failed=0
for offset in $offsets; do
  p="$tmp/$offset.json"
  paths+=("$p")
  node thirteen-turn-budget.mjs "${prefix[@]}" "$offset" > "$p" &
  pids+=("$!")
  if (("${#pids[@]}" == 4)); then
    for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
    pids=()
  fi
done
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node thirteen-turn-budget.mjs "$mer" "${paths[@]}"
