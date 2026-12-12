# Prepare exact ten-turn advice before the first roll

Build the research scorecard-bound adapter for the player's exact Big Point
comparison. Prepare a complete exact turn plan from the card after the last
score was entered, without using the first roll or any future dice. The
request uses the current dice only when retrieving the result. A pending
calculation, a changed scorecard, or a resource cap returns clearly marked
V1 advice, never a partial or stale exact report. The same finished plan
supports the first and later rolls of its own turn.

Replay the previously frozen 48 ten-turn scorecards (seeds 4259311000–
4259311047). Reusing them here is essential to measure how much of the
**same** proved first-move gain is ready by each hypothetical deadline.
Use the same 250k-state cap and 60-second timeout as the cold coverage
test. Where both methods solve, compare all player report values with the
cold root report, not only the recommendation. Timing is native Linux
under six concurrent benchmark workers. The windows are hypothetical
time from starting preparation until advice is requested, not actual player
behavior, frontend latency, or a measured speedup over the cold run.
No modifications to V1, main, draft PR, or deployed app.

## Reproduce

From this directory with Node 24 and a C++20 compiler:

```bash
out=$(mktemp -d)
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_EXTENDED_INTEGER -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE -DORACLE_STOP_VALUES \
  -DORACLE_WHOLE_TURN_SCORE_VALUES ../oracle-v47/exact_reachable.cpp -o "$out/native"
ORACLE_NATIVE_PREP="$out/native" node --test prepared-player-impact.checks.mjs action-impact-report.checks.mjs
pids=()
for i in 00 08 16 24 32 40; do
  node ten-turn-prepared-replay.mjs measure "$out/native" ten-turn-player-impact-data.jsonl "$i" "$((10#$i+8))" > "$out/rows.$i" & pids+=("$!")
done
for p in "${pids[@]}"; do wait "$p" || exit; done
cat "$out"/rows.* > "$out/holdout.jsonl"
node ten-turn-prepared-replay.mjs report "$out/holdout.jsonl" ten-turn-player-impact-data.jsonl
```

## Results

| Preparation head start | Exact reports out of 48 | Proved improvements available | Mean first-action lift with fallback |
| ---: | ---: | ---: | ---: |
| 0 s | 0 | 0 | 0 BP |
| 1 s | 2 | 1 | +0.0012 BP |
| 3 s | 17 | 5 | +0.0047 BP |
| 5 s | 26 | 7 | +0.0075 BP |
| 7.5 s | 34 | 11 | +0.0219 BP |

All 790 exact action rows matched the cold report, and both paths capped on
the same 14 roots. Median preparation took 2.97s on solved roots and 3.46s
on the 11 with better first choices. At 3s less than a quarter of the
full sample's gain was ready, despite half of the 34 solvable boards being
ready. The largest gain (+0.5546 BP from keeping three sixes) completed in
5.55s. Readiness is distinct from rendering: warm lookup, V1 baseline
calculation and Danish formatting together took a median 218 ms per
report under the benchmark workload. These timings do not establish an
on-phone experience.

Thirteen checks passed for the new route and the existing renderer.
Preparation helps reuse exact results on a given turn, but requires
several seconds to capture most of the measured advantage. Retain the
research option, not a blocking default or rollout commitment. The larger
unresolved goal is still better decisions earlier in the game; prioritize
an independently validated midgame decision improvement over shrinking
these timings in isolation.
