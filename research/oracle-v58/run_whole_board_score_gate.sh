#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
pids=()
paths=()
for phase in early middle; do
  for i in 0 40 80; do
    paths+=("$tmp/$phase-$i.json")
    node whole-board-score-gate.mjs "$phase" "$i" 40 > "$tmp/$phase-$i.json" &
    pids+=("$!")
  done
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node whole-board-score-gate.mjs --merge "${paths[@]}"
