# Exact joint timing, hold and scoring with nine rounds left

Research only, Dec 12, 2026. Extend the eight-turn factorial benchmark
one round earlier. The older nine-turn category benchmark only evaluated
the categories on the dice actually scored by V1. Here the benchmark
also integrates all possible last-reroll outcomes and optimizes the
hold and timing jointly.

Use 48 fresh fixed seeds (4259191000–4259191047), with V1 playing the
prefix to the second roll of the ninth-from-last turn. Evaluate all
legal score successors for all 252 final multiset outcomes with exact
eight-turn continuation values. This yields a root denominator of
7776^25 (one optional reroll plus 24 rolls of future turns). Under
each combination, hold the other decision families at V1. The optimum
in the fully relaxed cell is exact from the reached root, not from
the start of the game. Compare against V1 actions in that turn under
the same optimal eight-turn tail.

Allow 250,000 new memo states per successor and 180 seconds per root
batch. If any successor hits a cap, report coverage and preserve V1
for that root with no estimated exact gain or unproved override. If
V1 banked on the first roll, the switch point is not reached and the
policy changes nothing. Include such zeroes when reporting the overall
fallback policy. Nominal intervals describe variation across new
prefixes, not numerical uncertainty in solved positions.

Cold-check the first reached solvable root in each shard, including
every final-roll V1 scorer at the recommendation entry point and
ordered dice verification for all legal holds. Separately compare the
first four reached roots to the native direct root solver.

## Reproduce

From this directory with Node 24, GCC and Bash:

```bash
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER \
  -DORACLE_RESEARCH_DEEP_BATCH -DORACLE_COMPACT_REWARD_STATE -DORACLE_BEFORE_ROLL \
  -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS \
  -DORACLE_HOLD_MAX_LATTICE exact-boundary-batch.cpp -o /tmp/nine-batch
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_EXTENDED_INTEGER -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  ../oracle-v47/exact_reachable.cpp -o /tmp/nine-native
D="$PWD/exact-nine-joint-policy.mjs"
out=$(mktemp -d)
cd "$out"
pids=()
for i in 00 06 12 18 24 30 36 42; do
  node "$D" measure /tmp/nine-batch "$i" "$((10#$i+6))" > "rows.$i" & pids+=("$!")
done
for p in "${pids[@]}"; do wait "$p" || exit; done
cat rows.* > holdout.jsonl
node "$D" report holdout.jsonl > report.json
node "$D" native /tmp/nine-batch /tmp/nine-native > native.json
```

## Results (Big Points per sampled prefix)

| Optimized decision families | Mean exact gain | Nominal 95% across prefixes | Strict improvements |
|:---|---:|:---|---:|
| Category | +0.03894 | [+0.02126, +0.05661] | 32 / 48 |
| Held dice | +0.02094 | [+0.00761, +0.03428] | 13 / 48 |
| Category and held dice | +0.06365 | [+0.03929, +0.08802] | 34 / 48 |
| Timing | +0.01565 | [−0.00299, +0.03429] | 5 / 48 |
| All three | +0.06916 | [+0.04242, +0.09591] | 34 / 48 |

All 44 reached roots had complete exact values; four first-roll banks
never reached the targeted decision. No caps, timeouts, or declines in
expected value. The average for reached roots only was +0.07545 BP.
Adding hold choice to the exact category scorer increased the mean by
+0.02472. The category–hold interaction was +0.00377, with an interval
that includes zero. Optimizing timing after both adds +0.00551; all
three strict timing flips chose to bank rather than take V1's reroll.
Timing alone changed more roots, illustrating why isolated changes
cannot substitute for the joint policy. The largest joint gain on an
individual root was +0.42421 BP.

Solved 2,292 aftercard values, 404 confirmed cold. All 89 fully flexible
root action numerators on four reached roots matched the direct native
solver. The prior eight-round report regenerated unchanged and its first
two solved rows replayed byte-for-byte, together with the skipped row.

**Decision:** retain the exact ninth-turn method as a research candidate.
Next compare it in complete paired games with an **identical fully exact
eight-turn continuation** in control and challenger, using scoring-only
and joint challenger arms. The existing conditional eighth-turn pilot
starts at the second roll and is not, by itself, the full eight-turn
optimal continuation assumed here. Keep exact-route failures explicit
and report both conditional expectations and realized outcomes. No live
change or draft PR mutation.
