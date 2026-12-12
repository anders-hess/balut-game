# Independent midgame replication of the frozen last-reroll refit

Research only, Dec 12, 2026. A prior 48-board pilot at 16 turns found
+0.03890 expected Big Points per root vs V1, with a nominal 95% interval
[−0.00007, +0.07788]. Test that signal with more boards and deeper paired
sampling instead of tuning on the pilot.

- Fix the prior model and 0.05 BP switching margin byte-for-byte, and retain
  both old-weight ablations for comparison. Fix 128 fresh V1 prefixes with
  16 turns remaining. Change only which dice V1 holds on its last reroll,
  never the timing or category scorer. Include noneligible and nonswitching
  roots as zero. Don't use any pilot or training prefixes.
- For each root where any comparator switches, evaluate the distinct holds
  on two disjoint panels of 32 paired streams (64 total). All arms use V1
  category scoring and continue with V1 to a common exact seven-turn tail.
  Conditional tails are exact; the 16-turn estimates, including the panel
  comparisons, remain sampled. Each root is one observation for intervals.
- Predeclare a lower nominal 95% bound above zero vs V1 as the replication
  gate. This is a gate for further testing, not a rule for deployment. Panel
  means and sign agreement are diagnostics separate from the primary pooled
  result. Omitting the largest gain is a sensitivity check, not a gate.

## Reproduce

From this directory with Node 24, GCC and Bash:

```bash
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_BEFORE_ROLL -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE exact-boundary-batch.cpp -o /tmp/fixed-batch
D="$PWD/fixed-v1-hold-replication.mjs"
out=$(mktemp -d)
cd "$out"
pids=()
for i in 000 016 032 048 064 080 096 112; do
  node "$D" measure /tmp/fixed-batch "$i" "$((10#$i+16))" > "rows.$i" & pids+=("$!")
done
for p in "${pids[@]}"; do wait "$p" || exit; done
cat rows.* > holdout.jsonl
node "$D" report holdout.jsonl > report.json
```

## Results and decision

| Candidate | Mean Δ BP vs V1 | Nominal paired 95% interval | Switches (better / worse) |
|:---|---:|:---|:---|
| Frozen refit | −0.01579 | [−0.03031, −0.00128] | 20 (8 / 12) |
| Old weights, V1 scorer at inference | −0.02202 | [−0.03733, −0.00670] | 24 (7 / 17) |
| Old optimal-trained surrogate | −0.01552 | [−0.02927, −0.00177] | 35 (14 / 21) |

Of 128 starts, 114 were eligible, and all 114 V1 actions matched the actual
recommendation entry point. Evaluated 6,144 exact continuation endpoints;
144 of them matched a cold solve. A switched root with its cold audit replayed
byte-identically, and the original saved report still regenerates unchanged.

For the refit, the two panel means were −0.02435 and −0.00724. On the 20
switched roots, both panels favored the switch on five, both opposed it on
seven, and the signs differed on eight. Estimated dice-sampling SE of the
pooled mean was 0.00652 BP (using between-panel differences). The largest
estimated loss on one root was −0.46187 BP. The refit does not reliably beat
either old-weight variation: refit minus aligned +0.00622
[−0.00906, +0.02151], refit minus original −0.00027 [−0.01477, +0.01423].

**Reject all three variants for this use.** The promising pilot does not
replicate, even though the new labels fix the training/scoring mismatch.
Leave V1 holds unchanged in midgame research baselines. Do not iterate the
same ridge on this holdout. Next, measure the potential of a genuinely joint
decision: use exact value matrices at eight turns to independently vary
last-reroll timing, the held dice, and subsequent category scoring under
one common tail, counting V1's own baseline and the interaction effects.
This identifies where there is room for improvement before training a
different scorecard-value model. No draft PR or live app changes.
