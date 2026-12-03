#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER ../oracle-v47/exact_reachable.cpp -o "$tmp/integer"
if [[ "${1:-}" == "--checks" ]]; then
  node integer-tail-checks.mjs "$tmp/integer"
else
  g++ -O3 -std=c++20 -DORACLE_REUSE_HOLDS ../oracle-v47/exact_reachable.cpp -o "$tmp/float"
  node integer-tail-experiment.mjs "$tmp/integer" "$tmp/float" "$@"
fi
