#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ "${1:-}" == "--checks" ]]; then
  node rollout-checks.mjs
  exit
fi
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER ../oracle-v47/exact_reachable.cpp -o "$tmp/integer"
node rollout-probe.mjs "$tmp/integer" "$@"
