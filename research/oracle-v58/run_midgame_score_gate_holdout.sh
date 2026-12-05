#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
node midgame-score-gate-holdout.mjs --replay 0 1 2 3 > "$tmp/a.json" &
pids=("$!")
node midgame-score-gate-holdout.mjs --replay 4 5 6 > "$tmp/b.json" &
pids+=("$!")
paths=("$tmp/a.json" "$tmp/b.json")
for i in 0 90 180 270; do
  paths+=("$tmp/$i.json")
  node midgame-score-gate-holdout.mjs --fresh "$i" > "$tmp/$i.json" &
  pids+=("$!")
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node midgame-score-gate-holdout.mjs --merge "${paths[@]}"
