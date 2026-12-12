# Paired complete games: exact second-roll policy with eight turns left

Research only, Dec 12, 2026. A prior exact comparison isolated a gain
from improving category scoring and the last hold decision together. Here
both policies actually play complete sampled games on 128 fresh dice
streams, with a scoring-only control.

All arms share V1 through the first roll of the eighth-from-last turn.
If V1 banks there, all arms do so; this experiment changes decisions from
the second roll onward only. The unmodified V1 control then plays V1 to
completion. The other three arms share the same exact seven-turn solver
with no fallback:

1. **Tail7:** V1 until seven rounds remain.
2. **Category:** at the targeted turn, keep V1's timing and held dice, but
   score in the exact-best category either immediately or after reroll.
3. **Joint:** at the targeted turn, use exact values for bank versus reroll,
   for every hold, and for each final category.

On every roll, each arm receives the same dice innovations indexed by turn,
roll and position. When boards diverge all arms still receive a fair stream.
Retain V1's move on ties where feasible. Report both the **realized** final
Big Points and the **exact conditional** expectation differences at the
targeted decision, before observing the last reroll and remaining dice.
The latter integrate the full tail, not which moves happen to perform
better on a particular sampled continuation. Intervals describe variation
over fresh complete-game roots. This is not an opening or midgame change.

## Reproduce

From this directory with Node 24, GCC and Bash:

```bash
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_BEFORE_ROLL -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE exact-boundary-batch.cpp -o /tmp/jg-batch
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_EXTENDED_INTEGER -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  ../oracle-v47/exact_reachable.cpp -o /tmp/jg-native
D="$PWD/exact-eight-joint-games.mjs"
out=$(mktemp -d)
cd "$out"
pids=()
for i in 000 016 032 048 064 080 096 112; do
  node "$D" measure /tmp/jg-batch /tmp/jg-native "$i" "$((10#$i+16))" > "rows.$i" & pids+=("$!")
done
for p in "${pids[@]}"; do wait "$p" || exit; done
cat rows.* > holdout.jsonl
node "$D" report holdout.jsonl > report.json
```

## Results (128 paired games)

| Comparison | Realized mean BP per game | Nominal paired 95% | Wins / ties / losses |
|:---|---:|:---|:---|
| Tail7 vs V1 | +0.375 | [+0.115, +0.635] | 37 / 78 / 13 |
| Category vs V1 | +0.375 | [+0.119, +0.631] | 37 / 78 / 13 |
| Joint vs V1 | +0.445 | [+0.195, +0.696] | 39 / 79 / 10 |
| Category vs Tail7 | +0.000 | [−0.069, +0.069] | 4 / 122 / 2 |
| Joint vs Tail7 | +0.070 | [−0.053, +0.194] | 10 / 113 / 5 |
| Joint vs Category | +0.070 | [−0.032, +0.173] | 6 / 119 / 3 |

The **exact conditional expectation** at the targeted turn, averaged over
all 128 sampled V1 prefixes, was +0.03337 BP for Category vs Tail7
[+0.02459, +0.04214], +0.04663 for Joint vs Tail7 [+0.03549, +0.05776],
and +0.01326 for Joint vs Category [+0.00732, +0.01920]. The joint change
was strictly beneficial in expectation on 91 roots, tied on 37 and never
worse there; five paired games still ended worse than Tail7 on the single
realized continuation. The observations support the improvement in
expected value from these prefixes, not a statistically clear additional
realized-score gain from this particular 128-game sample.

Five roots banked before the second roll. The eighth-turn entry action
matched the app on all 128 roots. Solved 5,832 successor values (362 cold
matches), and made 3,617 exact tail decisions with no fallback and 46
memo hits, in addition to reusing whole finishes from identical scorecards.
Two paired games replayed byte-for-byte; the preceding research summary
also regenerated unchanged.

**Decision:** keep the joint second-roll policy as an exact late-game
research candidate. It is not a claim that the entire eighth turn is
optimized from the first roll, or that opening or middle phases improve.
Next use exact eight-turn tails to test the joint action choice with nine
turns left on independent boards. Report exact coverage and cap failures
separately, and compare the category-only and hold contributions on the
same positions. No promotion, draft PR mutation or app change.
