# Paired full games with joint ninth-turn advice and an optimal eight-turn tail

Research only, Dec 12, 2026. A prior benchmark proved positive conditional
gains from changing the last reroll and category with nine turns left.
This benchmark plays five policies on 96 untouched complete dice streams:

- **V1:** unchanged to the terminal score.
- **Tail7:** V1 until seven turns remain; exact thereafter.
- **Tail8:** V1 until eight turns remain; exact thereafter, including the
  first roll at eight. This is the matched control.
- **Category:** after the second roll at nine turns, optimize category
  choices while preserving V1's timing and hold. Use the same Tail8 policy.
- **Joint:** at the same second-roll roots, jointly optimize stop, hold,
  and category. Use the same Tail8 policy.

If V1 banks at the first roll at nine, the policies do not intervene.
When a ninth-turn value cannot finish, keep V1 at that root and label
the fallback. Never replace an unsolved eight-turn continuation with
V1 for a reported full-game contrast: record the budget failure and
exclude that entire paired game from realized results. Exact conditional
comparisons use the confirmed continuation values from the ninth-turn
batch, and are not omitted simply because a sampled rollout times out.
All variants couple the same turn/roll/position dice innovations. Preserve
V1 on ties where feasible.

The conditional exact mean integrates all unobserved dice at the
intervention point; realized final results have extra variance from using
one continuation per seed. Report both and distinguish them from an
opening/midgame improvement. No gameplay, drafts, or deployment changed.

## Reproduce

From this directory with Node 24, GCC and Bash:

```bash
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER \
  -DORACLE_RESEARCH_DEEP_BATCH -DORACLE_COMPACT_REWARD_STATE -DORACLE_BEFORE_ROLL \
  -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS \
  -DORACLE_HOLD_MAX_LATTICE exact-boundary-batch.cpp -o /tmp/n9g-batch
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_EXTENDED_INTEGER -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  ../oracle-v47/exact_reachable.cpp -o /tmp/n9g-native
D="$PWD/exact-nine-joint-games.mjs"
out=$(mktemp -d)
cd "$out"
pids=()
for i in 00 12 24 36 48 60 72 84; do
  node "$D" measure /tmp/n9g-batch /tmp/n9g-native "$i" "$((10#$i+12))" > "rows.$i" & pids+=("$!")
done
for p in "${pids[@]}"; do wait "$p" || exit; done
cat rows.* > holdout.jsonl
node "$D" report holdout.jsonl > report.json
```

## Results (Big Points per game, 96 paired fresh streams)

| Comparison | Realized mean | Nominal paired 95% | Wins / ties / losses |
|:---|---:|:---|:---|
| Tail7 vs V1 | +0.281 | [−0.054, +0.617] | 33 / 51 / 12 |
| Tail8 vs V1 | +0.188 | [−0.165, +0.540] | 31 / 51 / 14 |
| Joint vs V1 | +0.344 | [−0.002, +0.689] | 32 / 50 / 14 |
| Tail8 vs Tail7 | −0.094 | [−0.313, +0.126] | 8 / 79 / 9 |
| Category vs Tail8 | +0.010 | [−0.044, +0.065] | 2 / 92 / 2 |
| Joint vs Tail8 | +0.156 | [+0.007, +0.305] | 9 / 83 / 4 |
| Joint vs Category | +0.146 | [+0.007, +0.285] | 7 / 87 / 2 |

The exact conditional eighth-turn-tail matched gain from the ninth-turn
intervention was +0.04492 for Joint vs Tail8 [+0.03381, +0.05604] across
prefixes, +0.02849 for Category vs Tail8 [+0.02025, +0.03672], and +0.01644
for Joint vs Category [+0.00894, +0.02394]. Joint was strictly better in
expected value on 68 prefixes, tied on 28, and never worse. The positive
realized contrast is nominal and this sample's +0.156 estimate is noisy.
For intuition, an exact policy maximizes expected score, not the score
on one paired dice path. The negative realized Tail8–Tail7 estimate
does not show lower expectation, and its interval spans zero.

All 94 reached ninth-turn roots solved; two V1 first-roll banks bypassed
the intervention. All 96 complete games made it through the fully exact
continuations, with no routine fallback or excluded pairs. There were
4,974 exact ninth-turn successor values (452 cold-matched) and 3,872
computed exact tail actions (375 at eight turns), with 1,003 cache hits.
All 96 V1 entry actions matched the recommendation entry point. One
full paired setup replayed byte-for-byte; the prior nine-turn report
regenerated unchanged.

**Decision:** retain the joint candidate for late-game research. The
expected lift at this decision is clearer than its realized magnitudes,
and there is no evidence here about earlier phases. Next measure the
added gain from optimizing the **first** roll at nine turns, with all
three stages sharing the same exact continuation values; keep exact
coverage and full-game generalization separate.
