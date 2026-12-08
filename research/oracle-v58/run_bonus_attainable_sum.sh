#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
base=(-O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE
  -DORACLE_FIFTEEN_INTEGER -DORACLE_REPORT_PEAK_RSS -DORACLE_HOLD_LATTICE
  -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE)
g++ "${base[@]}" -DORACLE_BONUS_ATTAINABLE_SUM ../oracle-v47/exact_reachable.cpp -o "$tmp/lattice"
g++ "${base[@]}" ../oracle-v47/exact_reachable.cpp -o "$tmp/base"
g++ "${base[@]}" -UORACLE_REPORT_PEAK_RSS -DORACLE_BONUS_ATTAINABLE_SUM ../oracle-v47/exact_reachable.cpp -o "$tmp/lattice-test"
g++ "${base[@]}" -DORACLE_BONUS_ATTAINABLE_SUM bonus-attainable-sum-checks.cpp -o "$tmp/response-check"
"$tmp/response-check" >&2
node integer-tail-checks.mjs "$tmp/lattice-test" >&2
node bonus-score-lattice-checks.mjs "$tmp/lattice-test" >&2
pids=() paths=()
failed=0
for offset in $(node bonus-score-lattice.mjs --offsets); do
  p="$tmp/$offset.json"
  paths+=("$p")
  node bonus-score-lattice.mjs "$tmp/lattice" "$tmp/base" "$offset" > "$p" &
  pids+=("$!")
  if (("${#pids[@]}" == 3)); then
    for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
    pids=()
  fi
done
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node bonus-score-lattice.mjs --merge "${paths[@]}"
