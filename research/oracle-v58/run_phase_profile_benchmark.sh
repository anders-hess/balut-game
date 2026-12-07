#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
base=(-O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE -DORACLE_THIRTEEN_INTEGER
  -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS)
source=../oracle-v47/exact_reachable.cpp
g++ "${base[@]}" "$source" -o "$tmp/base"
g++ "${base[@]}" -DORACLE_PROFILE_PHASES "$source" -o "$tmp/profile"
pids=() paths=()
failed=0
for offset in $(node phase-profile-benchmark.mjs --offsets); do
  p="$tmp/$offset.json"
  paths+=("$p")
  node phase-profile-benchmark.mjs "$tmp/base" "$tmp/profile" "$offset" > "$p" &
  pids+=("$!")
  if (("${#pids[@]}" == 6)); then
    for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
    pids=()
  fi
done
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node phase-profile-benchmark.mjs --merge "${paths[@]}"
