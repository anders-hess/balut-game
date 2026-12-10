# Which scoring changes help?

Freeze the same afterstate scoring model and +0.10 predicted-BP threshold
as in the [4,096-stream phase replication](afterstate-score-phase-replication.md).
On another 4,096 streams (812420000–812424095), run v1 plus five versions
per phase. The four isolated versions accept the model's top alternative
only when it matches the named switch type. If it does not, keep v1's choice
rather than reconsidering the model's second-best action. Treat any zero as
a scratch. Window sizes and all reroll decisions remain unchanged. After
turn 24, integrate the same exact four-turn endpoint on each scorecard.
The comparisons use all streams, including ones with no changes.

| Window | Allowed override | Changed streams | Mean final BP vs v1 | Nominal 95% interval |
|---|---|---:|---:|---:|
| 22–24 left | All | 1,145 | +0.06275 | +0.03232 to +0.09318 |
| 22–24 left | Positive to positive | 756 | +0.04636 | +0.02155 to +0.07116 |
| 22–24 left | Positive to zero | 416 | +0.01723 | −0.00087 to +0.03532 |
| 22–24 left | Zero to positive | 40 | +0.00093 | −0.00448 to +0.00633 |
| 22–24 left | Zero to zero | 0 | 0 | Not exercised |
| 15–18 left | All | 2,171 | −0.01108 | −0.05053 to +0.02836 |
| 15–18 left | Positive to positive | 1,554 | +0.00248 | −0.03100 to +0.03596 |
| 15–18 left | Positive to zero | 404 | −0.01282 | −0.02917 to +0.00352 |
| 15–18 left | Zero to positive | 524 | −0.00012 | −0.01640 to +0.01616 |
| 15–18 left | Zero to zero | 17 | −0.00242 | −0.00481 to −0.00003 |

The opening all-decisions gain replicated on a second large cohort.
Positive-to-positive switches improved the average in the opening window
even after conservatively adjusting across all ten contrasts (approximate
family-wise 95% interval +0.011 to +0.082). None of the scratch variants
has a verified gain. Midgame zero-to-zero is too rare to interpret from the
nominal interval and fails the same multiplicity adjustment. Isolated policy
effects are not necessarily additive: changing one category can affect later
recommendations. Results do not say how to choose dice, whether to take a
score now, or how the model fares outside the two windows. No policy adopted.

Reproduce from the repo root:
```bash
bash research/oracle-v58/run_afterstate_score_phase_games.sh --decision-types
```
Check the output for exact signed sums in eight 512-stream blocks; the full
audit evaluated 7,954 boundary keys counted separately within workers.
