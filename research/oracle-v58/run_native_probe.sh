#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 ../oracle-v47/exact_reachable.cpp -o "$tmp/original"
g++ -O3 -std=c++20 -DORACLE_REUSE_HOLDS ../oracle-v47/exact_reachable.cpp -o "$tmp/optimized"
if [[ "${1:-}" == "--checks" ]]; then
  node native-tail-probe-checks.mjs "$tmp/optimized" "$tmp/original"
else
  node native-tail-probe.mjs "$tmp/optimized" "$tmp/original" "$@"
fi
