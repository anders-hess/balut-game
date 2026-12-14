# Does a learned scorecard valuation transfer to new last-roll decisions?

This experiment attempts to replace the earlier flat credit for getting a
scoring override with a fitted afterstate value. Train on all paired terminal
labels from the **previous** 32-position teacher panel. Within a root, regress
the difference of actual continuation Big Points, minus the difference of v1
BPIV, on differences in nine features of the actual scoring action. The
features are v1 BPIV and its bonus component, number-row reach with two
extra opportunities, Choice quota, zero, positive Straight/Full House/Balut,
and a middle-window interaction with BPIV. The opportunity and quota are
isolated-row quantities, not whole-board optima. Unordered afterstate pairs
in a root share a total weight of one. Ridge shrinkage (0.35) and a 0.10 BP
switch threshold were fixed before testing.

At a new root, anticipate the frozen joint scoring policy and evaluate each
last-roll outcome with the fitted value. Compute exact weighted expectations
of the hold outcomes. Suggest a different stop or hold only for an advantage
of at least 0.10 predicted BP, among the same v1 shortlist (gap at most 0.22;
best original alternate by action size). Confirm that a standalone evaluator
seeing only the board and dice reconstructs both the shortlist and the
expectations from the recorded branches before comparing against fresh labels.

New scorecards and new suffix streams were used for evaluation. Both arms
use v1 with joint scoring and the **same exact seven-turn tail** after the
intervention. The old v1 values are a predictive-error comparison within the
shortlist, and retaining the v1 action with joint scoring is the policy
baseline. Exactness applies to the immediate dice probabilities and to the
frozen tail, not to the full estimated action value. No claim is made about
effects per game (or about choices outside the shortlist). All analysis is
research-only; nothing is deployed.

## Reproduce

Compile the same integer solver as in [the preceding hold
experiment](./local-score-aware-hold.md), then run from this directory:

```sh
ORACLE_TEACHER_FRESH=1 node local-last-roll-teacher.mjs /tmp/oracle-exact > local-last-roll-teacher-fresh.json
node local-last-roll-teacher-check.mjs local-last-roll-teacher-fresh.json
node local-last-roll-calibration.mjs
```

## Held-out result: keep v1's stopping and holding

The 1,250 pairwise training differences came from 32 scorecards, not 1,250
independent positions. The new evaluation used 32 disjoint scorecards,
78 shortlisted actions and 283 unique terminal labels within roots.
It evaluated 20,105 boundary states and checked 64 separately in a cold run.
An independent checker reproduced the measured action means from the terminal
labels on every board.

| Window | Old BPIV gap RMSE | Fitted gap RMSE | Switches | Held-out incremental BP/contested position |
|---|---:|---:|---:|---:|
| Opening | 0.1256 | 0.1370 | 0 / 16 | 0 (no change) |
| Middle | 0.1186 | 0.2078 | 1 / 16 | −0.00384 [−0.01137, +0.00369] |

The only nomination was stopping with Choice 26 rather than rerolling one die
while holding two Fives and two Sixes: the model estimated +0.1305 BP,
but the 48-stream holdout estimated −0.0615. The separate 24-stream diagnostic
for the same decision estimated −0.0269. Neither alone proves the loss; the
decision comes from the poor predictive transfer and absence of reliably better
choices. Do not retain, tune on this panel, or run a whole-game promotion test.
