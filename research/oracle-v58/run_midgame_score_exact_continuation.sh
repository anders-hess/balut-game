#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_HOLD_LATTICE -DORACLE_BEFORE_ROLL ../oracle-v47/exact_reachable.cpp -o "$tmp/lattice"
if [[ "${1:-}" == "--frozen" ]]; then
  node midgame-score-exact-continuation.mjs --frozen "$tmp/lattice"
  exit
fi
node midgame-score-exact-continuation.mjs --sanity "$tmp/lattice" > "$tmp/sanity.json"
pids=()
paths=()
for spec in '0 1 2' '3 4 5' '6 7 8' '9 10' '11 12'; do
  read -ra indices <<< "$spec"
  p="$tmp/${indices[0]}.json"
  paths+=("$p")
  node midgame-score-exact-continuation.mjs "$tmp/lattice" "${indices[@]}" > "$p" &
  pids+=("$!")
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node midgame-score-exact-continuation.mjs --merge "$tmp/sanity.json" "${paths[@]}"
