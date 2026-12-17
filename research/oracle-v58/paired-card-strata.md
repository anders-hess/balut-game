# Removing first-die noise from hold and stop training labels

Use 12 natural single-die positions, three per combination of opening/midgame
and hold-versus-hold/hold-versus-stop. The prefix seeds start at 938401000.
Choose the counterfactual and root deterministically before evaluating values.
Do not filter for a particular dice pattern or estimated gain. The sample
covers one-die alternatives only and is not an estimate of whole-game gains.

For each of 24 independent later suffix streams per root, compare the two
actions under each of the six possible values of the current rerolled die.
A bank has one deterministic successor. Pair the same die value and the
same later stream across the two actions, use frozen scoring and v1
stop/hold thereafter, then solve the common seven-turn suffix exactly.
Equivalent score successors on the same initial card coalesce. Verify one
cold solver entry on every third root. Later choices remain approximate:
exactness applies only to the initial one-die probabilities and final solver.

Compare three estimators on the same 24-by-6 matrix for each position:

1. Pick a fresh uniform face and a fresh suffix for each pair.
2. Average all six faces on each suffix. By the law of total variance this
   removes the within-suffix die variance, but costs more. Compare projected
   variance per equal count of distinct exact-solver boundary queries. This is
   an endpoint-count proxy, not a measured runtime speedup.
3. For each block of six pairs, balance die faces exactly once and use
   independent suffixes. Its projected variance subtracts the between-face
   variance at the original number of pairs. These are empirical matrix
   estimates, not out-of-sample guarantees.

Use the same exact seven-turn solver build as the earlier research scripts:
```sh
node research/oracle-v58/paired-card-strata.mjs /path/to/exact-boundary-batch
```

## Results

| Group | All six faces, same suffix count | All six faces, equal projected endpoint cost | One balanced face per suffix, same pair count |
|---|---:|---:|---:|
| All 12 | 0.272 | 0.657 | 0.645 |
| Opening (6) | 0.185 | 0.459 | 0.572 |
| Midgame (6) | 0.360 | 0.854 | 0.717 |
| Hold vs hold (6) | 0.167 | 0.519 | 0.581 |
| Hold vs bank (6) | 0.378 | 0.794 | 0.708 |

Entries are mean ratios of projected variance relative to ordinary
one-face-per-pair sampling. Enumerating all six used 2.53 times as many
distinct endpoints on average, not six times, because many faces resolve
to the same scoring successor. At equal projected endpoint cost the
enumerated estimator was better in 10 of 12 positions, but worse in two
midgame timing cases. Equal-cost ratio interval across the 12 positions:
0.369–0.945 (nominal); small sample, not a measured runtime result.
The balanced-face calculation suggests a similar overall variance
reduction without evaluating six faces per suffix.

All 12 alternatives were negative directionally under six-face averaging.
In seed 938401029, using sampled faces suggested +0.099 BP; integrating
the current die moved that to −0.010 BP. That estimate is near a tie,
not evidence that the change would necessarily lose. This pilot measured
the labels, not a win for a new policy. Use balanced faces for broad screening
and six-face averaging for high-value near ties; confirm the projected
gains with independent suffix draws. The next modeling test should sample
competitive alternatives across multiple cards and targets, so it can
learn ranking near the decision boundary rather than primarily identifying
clearly weak moves.
