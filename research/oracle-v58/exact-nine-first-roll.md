# Exact first-roll value at nine turns remaining

Research only, Dec 12, 2026. A prior full-game experiment optimized
the ninth-from-last turn only from its second roll onward. Measure
the benefit of changing the first decision itself on new prefixes.
Run the same exact decomposition used earlier at eight turns, now
with an eight-turn optimal continuation.

For each of 64 fresh V1 prefixes with nine turns left, compute three
values before the first decision of the targeted turn:

- **V1 all turn:** V1's entire turn, then exact eight turns. Expand V1's
  scoring-outcome mass over both rerolls, preserving physical dice order
  at the second decision so that tied V1 holds use the real tie-break.
  Pad branches to two five-dice innovations. Integrate exact values for
  each distinct category and score resulting from this V1 policy.
- **V1 first, then optimal:** take V1's first action but otherwise
  optimize immediately after it, using the exact native value of the
  chosen action, including a V1 bank if that is what it chose.
- **Optimal from first:** maximize all legal immediate actions, with
  optimal later decisions and the same exact eight-turn tail.

Thus total gain = first-choice gain + later-choice gain, exactly for
each prefix. This isolates a **first decision after the first roll**,
not the value of the game from before its first dice are rolled. A
bank selected by V1 is held fixed in the middle comparator. Keep the
whole-stage policy at V1 on any unresolved root and explicitly log the
cap/timeout. The offline budget is 250,000 states, 60 seconds for the
direct root, and 180 seconds for the successor batch. The denominator
7776^26 pads the two optional current rerolls and the 24 future rolls.

Check V1 actions at the app's entry point, legal score/hold values
against independent bounds via nativeProbe, and the first solved
successor batch in each shard cold. The preceding eight-turn frozen
benchmark still verifies its integer distribution, integration and
rows. Nominal intervals below describe sampling across prefixes only.

## Reproduce

From this directory with Node 24, GCC and Bash:

```bash
node eight-turn-expectation.mjs --holdout --frozen
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER \
  -DORACLE_RESEARCH_DEEP_BATCH -DORACLE_COMPACT_REWARD_STATE -DORACLE_BEFORE_ROLL \
  -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS \
  -DORACLE_HOLD_MAX_LATTICE exact-boundary-batch.cpp -o /tmp/n9f-batch
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_EXTENDED_INTEGER -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  ../oracle-v47/exact_reachable.cpp -o /tmp/n9f-native
D="$PWD/exact-nine-first-roll.mjs"
out=$(mktemp -d)
cd "$out"
pids=()
for i in 00 08 16 24 32 40 48 56; do
  node "$D" measure /tmp/n9f-batch /tmp/n9f-native "$i" "$((10#$i+8))" > "rows.$i" & pids+=("$!")
done
for p in "${pids[@]}"; do wait "$p" || exit; done
cat rows.* > holdout.jsonl
node "$D" report holdout.jsonl > report.json
```

## Results (64 fresh prefixes)

| Adaptive policy improvement | Exact mean Δ Big Points | Nominal 95% across prefixes | Strict improvements |
|:---|---:|:---|---:|
| Whole turn vs V1's whole turn | +0.06275 | [+0.04739, +0.07811] | 58 / 64 |
| First decision vs V1 first, later decisions optimal in both | +0.02300 | [+0.01183, +0.03417] | 21 / 64 |
| Later decisions, with V1's first action in both | +0.03975 | [+0.02996, +0.04953] | 57 / 64 |

All 64 roots solved, with no cap or timeout, including 1,537 legal
root-action values and 734 distinct V1 score endpoints. The largest
root used 210,981 states; 104 successor values matched cold solves.
All 64 cached V1 first recommendations matched the app entry point.
The independent ordered V1-roll expansion covered 26,640 distinct
second-roll outcomes across roots. Two nine-turn rows replayed
byte-for-byte. V1 initially rerolled on 60 roots, banked on four, and
all 21 first-choice improvements changed which dice to hold, not
whether to roll.

Example: on seed 4259251032 the dice are 1, 4, 2, 5, 2. V1 keeps only
the five. With the actual scorecard on this prefix, the exact optimum
keeps one each of 1, 2, 4 and 5, rerolling the duplicate 2. With optimal
play after both compared moves, that adds **+0.17502 expected final
Big Points**. Keeping 2, 4 and 5 adds +0.15849, and keeping 4 and 5 adds
+0.04097; these deltas are not Small Points or universal rules for these
dice. The largest whole-turn gain across the 64 boards was +0.27473 BP.

**Decision:** measure the full nine-turn exact route on fresh paired
complete games against both V1-first-then-optimal and the exact-eight
baseline. For an eventual display, keep the same optimal continuation
for each action delta and retain V1 on exact ties. These are isolated
late-game optima, not a result about opening or midgame, and the live
app is unchanged.
