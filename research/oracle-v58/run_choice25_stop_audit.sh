#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
base=(-O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE -DORACLE_FOURTEEN_INTEGER -DORACLE_REPORT_PEAK_RSS)
solver="$tmp/solver"
node choice25-stop-audit.mjs --manifest > "$tmp/roots.json"
export ORACLE_CHOICE25_ROOTS="$tmp/roots.json"
if [[ "${1:-}" == "--reference" ]]; then
  g++ "${base[@]}" ../oracle-v47/exact_reachable.cpp -o "$solver"
  offsets=$(node choice25-stop-audit.mjs --reference-offsets)
  mer=--reference-merge
  prefix=(--reference)
  batch=4
else
  g++ "${base[@]}" -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE \
    ../oracle-v47/exact_reachable.cpp -o "$solver"
  offsets=$(node choice25-stop-audit.mjs --offsets)
  mer=--merge
  prefix=()
  batch=4
fi
pids=()
paths=()
failed=0
for offset in $offsets; do
  p="$tmp/$offset.json"
  paths+=("$p")
  node choice25-stop-audit.mjs "${prefix[@]}" "$solver" "$offset" > "$p" &
  pids+=("$!")
  if ((${#pids[@]} == batch)); then
    for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
    pids=()
  fi
done
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node choice25-stop-audit.mjs "$mer" "${paths[@]}"
