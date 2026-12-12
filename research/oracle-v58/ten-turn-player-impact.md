# Exact player impact at ten turns: independent coverage and first-choice gain

Following the player impact report, freeze seeds 4259311000–4259311047:
48 fresh games, V1 prefixes, and the actual first roll with ten turns left.
Use the normal V1 entry point to anchor each action's exact expected final
Big Points, with optimal continuation under both choices. Benchmark two
native state caps (50k and 250k) with a 60-second hard limit; alternate their
execution order. The runner exercises the actual research report and renderer,
checks the denominator and action classifications, and hashes all reported
action values. Where both budgets solve, require exact hash parity. Caps
must not show numerical differences, and retain V1 unchanged.

This measures a change to **the first action only**, not the entire tenth turn,
the rest of the game, or app latency. The "fallback first-choice gain" uses
zero on unsolved roots because both arms take the same action there; it does
not impute an exact optimal value. Solved-only gain is selected by coverage.
Wall time includes wrapper overhead under six concurrent workers on native
Linux, not browser, server, or phone measurements. No app, draft PR, or
deployment change.

## Reproduce

From this directory with Node 24 and a C++20 compiler:

```bash
out=$(mktemp -d)
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_EXTENDED_INTEGER -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  ../oracle-v47/exact_reachable.cpp -o "$out/native"
pids=()
for i in 00 08 16 24 32 40; do
  node ten-turn-player-impact.mjs measure "$out/native" "$i" "$((10#$i+8))" > "$out/rows.$i" & pids+=("$!")
done
for p in "${pids[@]}"; do wait "$p" || exit; done
cat "$out"/rows.* > "$out/holdout.jsonl"
node ten-turn-player-impact.mjs report "$out/holdout.jsonl"
```

For the cross-path audit, compile the score-successor exporting variant and
recompute the first solved board of each seed block. The independent JS
in-turn Bellman pass must give the same action report as the cold native root.
This checks in-turn aggregation and report assembly independently, not all
native successor values.

```bash
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_EXTENDED_INTEGER -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE -DORACLE_STOP_VALUES \
  -DORACLE_WHOLE_TURN_SCORE_VALUES ../oracle-v47/exact_reachable.cpp -o "$out/audit"
node ten-turn-player-impact.mjs audit "$out/audit" "$out/holdout.jsonl"
```

## Results

| State cap | Exact coverage | Better first move | V1 already optimal in solved positions | Mean lift over all 48 starting positions |
| ---: | ---: | ---: | ---: | ---: |
| 50k | 4/48 | 1 | 3 | +0.0012 BP |
| 250k | 34/48 | 11 | 23 | +0.0219 BP |

All 14 unresolved positions at the larger cap explicitly fell back to V1.
All 11 proved changes were different sets of dice to hold, not switches to
scoring. Among the 34 solved positions, mean lift was +0.0309 BP. All 790
reported exact action rows covered the legal set. The four positions solved
at both budgets had identical reports; the independently aggregated
pre-roll path matched all 114 action rows on six audit positions.

The strongest position was 3–4–6–6–6: hold the three sixes rather than the
3 and 4, for +0.5546 expected Big Points. It contributes just over half of
the measured total gain. Without it, the remaining 47 positions average
+0.0106 BP. The nominal paired normal interval for the larger-cap mean
across the whole sample is [−0.0014, +0.0452] and is descriptive; the exact
per-position comparisons, not this interval, establish the individual gains.
The test did not measure total gameplay gain from ten versus nine turns.

Median native wrapper time at 250k was 7.60s over all attempts (5.28s on
successful rounds, with parallel workload). Do not make ten-turn cold
computation a default. Next: test whether advance computation can recover
the exact report by the actual decision point, especially for positions
where the larger cap changes advice. Keep the nine-turn candidate and the
unresolved state separate.
