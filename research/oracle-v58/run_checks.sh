#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 ../oracle-v47/exact_reachable.cpp -o "$tmp/oracle-reference"
node checks.mjs "$tmp/oracle-reference"
