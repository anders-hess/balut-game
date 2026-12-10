# Faster exact state-cap preflight

The previous state counter compares whole canonical scorecards in a
node-based hash set. This experiment uses the solver's existing lossless
60-bit key. Compare a standard set of packed keys and a flat table of
packed keys with linear probing. All three execute the same canonical
transitions and stop on the same cap + 1th new key. Hash collisions compare
full keys, not only hashes. The flat table uses a power-of-two capacity at
a load of at most 50%, reserves zero for empty, and never inserts terminal
states, so no stored key can equal zero.

Run all three variants sequentially for each of 64 first-roll scorecards
at ten turns, rotating call order by board. Compare 32 archived roots to
their independently run native cap/count outcomes from the prior experiment
and 32 disjoint fresh roots across variants. An additional checked build
round-trips the packed state on every visited edge for eight boards.
Report elapsed offline subprocess timings on the single-worker benchmark;
do not compare absolute timings directly to eight-worker earlier figures.

| Counter | Median | p95 | Median when capped |
|---|---:|---:|---:|
| Canonical struct in hash set | 403 ms | 762 ms | 709 ms |
| Packed key in hash set | 307 ms | 610 ms | 540 ms |
| Packed key in flat table | 230 ms | 416 ms | 382 ms |

All 64 outcomes and reported counts matched, including 48 in budget and
16 over budget. The flat table cut median elapsed preflight time by 42.8%.
On the 32 archived boards, parity with real native results is preserved;
the 32 fresh boards compare the counters, not the native value solver.
This changes resource admission cost only. It does not accelerate the
subsequent Bellman solve or alter expected Big Points. The flat table uses
4 MiB for key storage at the measured cap, excluding traversal and
process overhead. Not used in the live app.

```sh
bash run_ten_turn_packed_count.sh
node ten-turn-packed-count.mjs --frozen
```
