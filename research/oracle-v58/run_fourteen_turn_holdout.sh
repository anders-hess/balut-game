#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
case "${ORACLE_FRONTIER_TURNS:-14}" in
  14) width=ORACLE_FOURTEEN_INTEGER ;;
  15) width=ORACLE_FIFTEEN_INTEGER ;;
  *) echo "Unsupported frontier depth" >&2; exit 2 ;;
esac
base=(-O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE "-D$width" -DORACLE_REPORT_PEAK_RSS)
solver="$tmp/solver"
if [[ "${1:-}" == "--reference" ]]; then
  g++ "${base[@]}" ../oracle-v47/exact_reachable.cpp -o "$solver"
  offsets=$(node fourteen-turn-holdout.mjs --reference-offsets)
  mer=--reference-merge
  prefix=(--reference)
  batch=4
else
  g++ "${base[@]}" -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE \
    ../oracle-v47/exact_reachable.cpp -o "$solver"
  offsets=$(node fourteen-turn-holdout.mjs --offsets)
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
  node fourteen-turn-holdout.mjs "${prefix[@]}" "$solver" "$offset" > "$p" &
  pids+=("$!")
  if ((${#pids[@]} == batch)); then
    for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
    pids=()
  fi
done
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node fourteen-turn-holdout.mjs "$mer" "${paths[@]}"
