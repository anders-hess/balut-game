# Whole-scorecard value from actual category outcomes

Instead of adding a rule for a particular roll, estimate the
value of every possible next scorecard. Learn distributions of
remaining category Small Points and positive cells from 4,096
fresh V1 trace games. Compare a model that only uses the number
of filled cells with a model conditioned on filled cells,
current category total, and number of positive cells. The
conditional histogram is smoothed toward the count-only
histogram with 32 prior observations, fixed before scoring the
validation set.

Within a category, the suffix is an empirical joint distribution
rather than a normal approximation. Across categories, the
forecast assumes independence. Convolve projected Small Points
on the entire card to price the actual discrete bonus thresholds;
price category Big Points separately, then add their expectations.
The current turn weights all legal dice outcomes and backs up
every hold and score through zero, one, or two remaining rerolls.
The Bellman recurrence is exact for the supplied projected
terminal values up to floating-point rounding; the terminal
values themselves are estimates, not mathematical bounds or
optimal future play.

Compare with V1 on 27 exact archived 12–14-turn positions with
independent native cross-checks. Their traces are not used in
training or to tune parameters. The positions are reused as
an engineering benchmark; they are not a population-wide
estimate or an independent whole-game quality result.

## Exact benchmark

| Method | Exact best / 27 | Mean loss vs exact best |
|---|---:|---:|
| V1 | 11 | 0.0618 BP |
| Count-only projection | 7 | 0.0764 BP |
| Conditioned projection | 11 | 0.0802 BP |

The conditioned projection reduced pairwise misorders or ties on
material score gaps (at least 0.05 BP) from 348 to 210 of 3,726
pairs relative to count-only. But at the actual top choice it
beat V1 in eight positions and lost in nine. Neither model should
replace V1. Across 482 legal actions, mean absolute error in the
predicted gap to V1 was 0.2204 BP for count-only and 0.2047 for
conditioned. That is an estimate-quality result, not a gameplay
improvement.

Both models match independent exact Bellman values on 350
one-turn action checks. A separate two-category Cartesian
enumeration tested the forecast and conditioning arithmetic.

## Shortlist use

The conditioned model put an exact best move in its top three
on 18/27 positions, or 21/27 when including V1's own move,
versus 11/27 for V1 alone. An exact referee picking among those
four choices would reduce mean regret to 0.0197 BP on this test
set. The count-only shortlist plus V1 captured 17/27, with
0.0310 BP regret under the same exact referee. These are
diagnostic best-case shortlist numbers: the empirical model
cannot itself identify the correct finalist.

Test that nomination role against the existing screening
shortlists on new early and middle positions with the same
confirmation budget. Don't adopt the model's first pick
directly. The live app is unchanged.

```sh
node research/oracle-v58/whole-card-value-checks.mjs
node research/oracle-v58/whole-card-value-audit.mjs
node research/oracle-v58/whole-card-value-audit.mjs --frozen
```
