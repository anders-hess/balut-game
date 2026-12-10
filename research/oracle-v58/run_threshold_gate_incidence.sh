#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
pids=()
paths=()
for i in 0 1 2 3 4 5; do
  paths+=("$tmp/$i.json")
  node threshold-gate-incidence.mjs "$i" > "$tmp/$i.json" &
  pids+=("$!")
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node threshold-gate-incidence.mjs --merge "${paths[@]}"
