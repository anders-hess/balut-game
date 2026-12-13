# Bank now or reroll exactly one die?

The previous passes tested scoring categories after v1 decided to bank.
This one tests **timing** only, in a different decision family. At the second
decision, when v1 would hold four dice and roll the remaining one, compare
banking now against that *same* v1 hold. If banking, use the category v1
would choose on those dice with no rolls left. If rerolling, use v1's scorer
on the resulting dice. Neither the held dice in the reroll arm nor the
category ranking in either arm is changed.

## Exact within-turn average and sampled continuation

For the proposed reroll, enumerate the six physical outcomes at probability
1/6. Compare the scorecard right after the bank with the average features of
the six rolled scorecards. A previous scoring fit provides a transfer
control: apply its weights to that difference without any refitting.
The candidate instead learns the weights from this *timing* decision.
Features capture the Big Point threshold, category capacity and Small Point
bonus differences after scoring, not just the raw sum of the five dice.

Freeze two windows (22–24 turns left and 15–18), collect the first eligible
v1 decision per seed until there are 40 training roots in each. For each
root take four fresh suffix streams. On every stream, vary the rerolled
die across all six values while fixing subsequent innovations common to
all six afterstates and to the bank arm. The remainder is v1 until the
common exact seven-turn boundary. Store the integer sum of six times the
bank's value minus the six reroll values on each stream and divide by
6 × 4 × the solver denominator. This integrates the immediate die and
the last seven turns; four sampled paths in between do not prove an
optimal answer to an early decision. Fit ridge (same lambda .08, adding an
intercept), with a +0.10 estimated BP threshold to override; otherwise
follow v1. The transfer control uses the same threshold without an intercept.

Independent test: on 1,024 new games, pair each phase/method with unchanged
v1 decisions before the same exact tail. Run each policy from the initial
roll and score all remaining turns in expectation using the exact terminal
solver. The chooser can change more than one eligible decision within the
assigned phase window. Compare expected final Big Points over all games,
including those with no overrides, report natural trigger rates and counts.
An eligible position with v1 using a different number of held dice, or
deciding to stop, is out of scope. Nothing is deployed.

```bash
ORACLE_MODEL_OUT=/tmp/one-die-model.json \
  bash research/oracle-v58/run_one_die_stop_calibration.sh > /tmp/one-die-results.json
```

Unit check verifies the six distinct equiprobable physical replacements,
including rolling the same number again. Shards cold-check the first
training endpoint set for exact integer equality. Missing exact endpoints
abort the run. The report retains signed endpoint sums in eight seed blocks.

## Results: no improvement over v1

Training solved 1,108 distinct endpoint queries within training panels.
In the test, 652 opening and 781 middle game prefixes had an eligible v1
reroll. There were 180 distinct exact endpoint queries within divergent
test games; identical trajectories or cards need no comparison. Results
below are Big Points per game, with nominal paired 95% intervals.

| Window | Method | Mean vs v1 [interval] | Changed games | Better / worse / tied |
|---|---|---:|---:|---:|
| Opening | Transferred scoring fit | −0.00101 [−0.01601,+0.01399] | 38 | 5 / 8 / 1,011 |
| Opening | Timing-specific fit | −0.00270 [−0.01719,+0.01180] | 22 | 3 / 12 / 1,009 |
| Middle | Transferred scoring fit | −0.00587 [−0.01784,+0.00610] | 33 | 6 / 10 / 1,008 |
| Middle | Timing-specific fit | −0.00002 [−0.01738,+0.01735] | 91 | 33 / 22 / 969 |

Timing calibration relative to the transferred model was −0.00169
[−0.02201,+0.01864] in the opening and +0.00586 [−0.01283,+0.02454]
in the middle. Neither is secure. Some overrides produce the same scoring
result as continuing; those games are still included with zero delta.

The worst timing-fit losses in both phases booked Fours 8 instead of
rerolling four distinct dice with one straight-completing face out of six.
The resulting sampled prefixes finished their common boundary with −4.07
and −4.02 BP vs v1. These are trajectory-level outcomes, not conditional
regret estimates for those bank choices. The worse middle result preceded
a changing scorecard on both trajectories, not a difference in the exact
tail policy.

Do not adopt. To learn from the large-loss cases without tuning on them,
a future independent test can concentrate information on near-tie
decisions with asymmetric reroll outcomes. A position-specific evaluation
can estimate expected final Big Points for all exact within-turn branches
with more independent matched continuations where uncertainty matters,
rather than selecting only from a shared linear regression.
