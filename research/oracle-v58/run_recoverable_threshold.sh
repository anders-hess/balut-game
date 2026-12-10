#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
node recoverable-threshold.mjs even > "$tmp/even.json" &
a=$!
node recoverable-threshold.mjs odd > "$tmp/odd.json" &
b=$!
failed=0
wait "$a" || failed=1
wait "$b" || failed=1
((failed == 0))
node recoverable-threshold.mjs --merge "$tmp/even.json" "$tmp/odd.json"
