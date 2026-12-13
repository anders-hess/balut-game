# Does sharing a roll make a category slot more valuable?

Scoring only, after v1 has chosen to stop. Both moves must be positive;
rerolls, stop decisions and scratches remain v1. The opening policy covers
22–24 turns left, the middle policy 15–18. Neither policy runs in the other
window. The frozen exact seven-turn solver is common to all arms.

## A mathematically defined competition feature

A natural five-die roll can meet both a Choice target and another category
target, but cannot fill both fields. Enumerate all 7,776 ordered natural
rolls, then count the four joint hit types for each pair of categories.
The targets are four matching dice for Fours, Fives and Sixes, 25 for
Choice, and any legal positive result in the other three categories. For
sum categories, estimate the number of hits needed by dividing the score
deficit by the target score, rounding up and capping at open slots. For
Straight/Full House, all remaining slots need a hit if the bonus is still
live; Balut asks for at least one future hit if a slot remains.

Over the remaining turns, compute the probability of satisfying both
quotas from the same natural rolls. First allow one roll to count in both
quotas, then require each hit to be assigned to only one category; the
probability loss is the new feature. For A-only, B-only and shared hits
(x,y,z), the actual assignment is feasible iff
(max(0,a-x)+max(0,b-y)le z). The two tests use identical dice and
hit definitions. Unit checks also brute-force ordered hit streams and all
assignments on small cases.

The probability recursion counts the specified quota event exactly
(up to floating-point rounding), not Balut strategy. In particular it uses
first rolls only, quotas rather than true thresholds in some categories,
an offline assignment with hindsight, and only two categories at a time.
The game-value coefficient learned from this feature is an estimate,
not a new bound or an exact result for scoring decisions.

## Training and test

For each phase, collect up to 96 v1 stopping roots and six independent paired
continuations per root. Score each positive alternative, follow frozen v1,
and integrate the exact expected outcome at seven turns left. Relative to v1,
fit ridge regressions of those deltas with equal root weights: one model has
the existing additive scorecard features, the other also has the deltas in
21 pair-competition features (some are identically zero). Freeze both with
the same +0.10 BP switch threshold and prefer v1 on ties/no evidence.

Evaluate four policies on 512 new paired games, unchanged v1 as the control policy, and identical
dice streams by turn and roll.
Each policy can act throughout its assigned window, on positions reached
by its own previous choices. Integrate the exact terminal seven-turn
expectation in both arms. Unchanged games contribute zero. Report mean
final BP, changes, adverse examples and paired game-level intervals. This
is a whole-game **expected** policy comparison, not observed win rate and
not a proof of early optimality. The paired plain-model arm isolates the
incremental contribution of the competition features. Neither training nor
test uses the Choice 25 rule as an independent override.

From the repo root:

```bash
ORACLE_MODEL_OUT=/tmp/slot-model.json \
  bash research/oracle-v58/run_slot_competition_audit.sh > /tmp/slot-results.json
```

The archived model and measured comparison are research-only. An isolated
pilot is not grounds to replace live v1.

## Results: reject this candidate

All 512 paired games completed. Training evaluated 3,258 exact continuation
endpoints, with 91 eligible opening roots and 85 middle roots. The comparison
evaluated 542 distinct exact boundary values across games with divergences.
These are expected final Big Points per game, with nominal paired 95%
intervals.

| Window | Competition model vs v1 | Interval | Changed games | Won / lost / tied expected values |
|---|---:|---:|---:|---:|
| Opening | −0.1233 | [−0.2167, −0.0299] | 153 | 61 / 92 / 359 |
| Middle | −0.0338 | [−0.0904, +0.0227] | 141 | 70 / 69 / 373 |

Both competition-feature policies made the **same decisions as their
additive-only controls** in all 512 games. So this test shows no incremental
decision signal from adding the first-roll feature under the frozen fit.
It does not establish that slot competition is unimportant, or that no
better approximation can capture it.

Two of the worst opening prefixes gave up a legal Balut 40 to take Fours
20 on five fours. The worst opening trajectory reached the boundary at
−7.68 expected BP vs v1 after two changes; a second with the Balut→Fours
change alone reached −7.47. The worst middle loss used Choice 24 instead of
Sixes 12 and reached −4.16 expected BP vs v1. These are trajectory-level
outcomes, not the conditional expected effect of the scored move.

A stronger next experiment would explicitly sample rare high-impact
opportunity sets during training, starting with independently sampled
Balut and Full House alternatives, and use matched exact-tail labels for
their long-run value. Then measure natural-frequency whole-game results
on fresh seeds, checking also if that makes routine decisions worse. Do
not tune the old model against this holdout or treat the listed cases as
proof that a blanket category override is correct.
