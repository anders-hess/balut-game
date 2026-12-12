# Last-reroll model trained against the category scorer it actually uses

Research only, Dec 12, 2026. The prior 31-feature surrogate was trained with
optimal scoring, but then normally played with V1 scoring. Changing the
features at inference made the objective more consistent without changing the
training labels. This experiment fits the **same feature family directly to
V1-forced score choices**, keeping stop/roll timing and scoring unchanged.

## Protocol

- Predeclare a single ridge model (lambda 0.08) and keep the previous 0.05 BP
  switch margin. No holdout tuning. Each eligible training board weighs one,
  regardless of how many legal holds its dice admit.
- On 48 new V1 prefixes with eight turns left, take the second-roll decision
  when V1 opts to reroll. For each of the 252 final-roll multisets, fix the
  actual V1 category and value the resulting seven-turn card exactly.
  Integrate every legal hold with integer dice multiplicities. Regress the
  exact hold value minus the V1 hold value on the corresponding contrast of
  expected features. Deduplicate identical scored successors per root.
- Freeze on that cohort, compare to V1, the old optimal-trained predictor,
  and that predictor with V1 scoring forced at inference. Use 48 untouched
  prefixes each at eight and 16 turns. Include ineligible boards as ties and
  report switches, paired differences and losses. At eight turns also measure
  the best possible *hold* under the same V1 scoring constraint.
- At eight turns the root values are exact under the forced-scoring
  continuation; the interval describes generalization across roots. At 16
  turns each changed hold uses 24 matched dice streams, V1 until seven turns
  remain, and the same exact tail. Those root comparisons are estimates.
  The intervals are nominal paired normal intervals, not a simultaneous
  release certificate or whole-game comparison.

## Reproduce

From this directory with Node 24, GCC and Bash:

```bash
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_BEFORE_ROLL -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE exact-boundary-batch.cpp -o /tmp/fixed-batch
D="$PWD/fixed-v1-hold-fit.mjs"
out=$(mktemp -d)
cd "$out"
node "$D" parity
for i in 00 08 16 24 32 40; do node "$D" train /tmp/fixed-batch "$i" "$((10#$i+8))" > "train.$i" & done
wait
cat train.* > train.jsonl
node "$D" freeze train.jsonl > model.json
for i in 00 12 24 36 48 60 72 84; do node "$D" test /tmp/fixed-batch "$PWD/model.json" "$i" "$((10#$i+12))" > "test.$i" & done
wait
cat test.* > test.jsonl
node "$D" report test.jsonl > report.json
```

## Results (Big Points per sampled root, including unchanged starts)

| Turns left | Candidate | Mean vs V1 | Nominal 95% interval | Switches (better / worse) |
|---:|:---|---:|:---|:---|
| 8 | Old optimal-trained | +0.00564 | [−0.00088, +0.01216] | 5 (4 / 1) |
| 8 | Old, forced V1 scoring | +0.00505 | [−0.00139, +0.01150] | 5 (4 / 1) |
| 8 | Retrained on forced V1 scoring | +0.00215 | [−0.00779, +0.01208] | 9 (6 / 3) |
| 16 | Old optimal-trained | +0.03568 | [−0.00147, +0.07283] | 13 (10 / 3) |
| 16 | Old, forced V1 scoring | +0.03037 | [−0.00691, +0.06766] | 9 (7 / 2) |
| 16 | Retrained on forced V1 scoring | +0.03890 | [−0.00007, +0.07788] | 12 (8 / 4) |

Forty-four training roots produced 798 weighted hold contrasts. In each holdout
38 of 48 roots qualified. At eight turns, 12 of 48 starts admitted an exact
better hold (conditional upper benchmark +0.01018 BP); the refit left
0.00803 BP of mean regret and had one exact loss of −0.17360. The midgame refit
came close to a positive lower bound but did not clear it. Its difference from
the aligned old method is +0.00853 [−0.01118, +0.02823]; even the refit's own
estimated gain drops to +0.02644 if the single +0.62463 root is omitted
(sensitivity only, not the primary estimate).

Batch and cold verified 263 successor values without disagreement (119
training, 108 eight-turn holdout, 36 midgame). Computed 1,033, 842 and 984
successor values respectively. All 120 eligible actions matched the V1
entry point; prior archived choices 54/54 and two training/two holdout row
replays were identical.

**Decision:** no promotion. The training-policy mismatch alone does not
explain the weak transfer. Run a fresh 128+ root midgame trial with the frozen
weights and more paired continuations per changed root before considering
the midgame signal real. If it does not replicate, prioritize approaches that
change the value model rather than retuning the 31-feature ridge. No app,
draft PR, or deployed policy changed.
