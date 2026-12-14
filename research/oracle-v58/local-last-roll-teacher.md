# Last-roll training targets from paired scorecard continuations

The flat credit given to a potential scoring override in the preceding
experiment did not reliably improve the late-in-turn choice. Replace that
proxy with paired continuation values at each reachable afterstate on
32 contested scorecards, sampled from separate seeds. The two phase windows
are 22–24 turns left and 15–18 turns left. Each contains eight v1 stops and
eight v1 one-/two-die rerolls; this is intentionally a balanced local diagnostic,
not a representative sample of all games.

Shortlist v1 and the best alternative by original v1 BPIV of each eligible
size (stop, keep three or keep four), within 0.22 of v1. The shortlist may omit
better actions. For each action, enumerate the exact 1/6/36 immediate rolled
outcomes using multiset multiplicities and merge outcomes that lead to the
same scorecard under the frozen joint scoring policy. The integer weights
sum to 36. Compute a paired value difference at every such scorecard under
24 seen training streams and 48 disjoint held-out streams. Both arms use the
same v1 continuation with joint scoring overrides and exact final seven turns.
Intermediate policy rollouts remain sampled. No end-to-end optimality is
claimed. Verify that weighted terminal labels reconstruct both panels'
action-level differences.

The retrospective teacher selects by the 24-stream panel and requires an
estimated gain of at least 0.08 BP. Evaluate that selection, without looking
again at other choices, on the 48-stream holdout. The held-out effects use
roots as the statistical unit. These data are labels for a future model, not
a recommendation rule for the live app. In particular neither an action's
holdout label nor the within-root search is available to an untrained model.

## Reproduce

From this directory, compile the integer solver as in
[the preceding experiment](./local-score-aware-hold.md), then run:

```sh
node local-last-roll-teacher.mjs /tmp/oracle-exact > local-last-roll-teacher-results.json
node local-last-roll-teacher-check.mjs
```

All files are research-only. The live v1 and draft PR #3 remain untouched.

## Results and decision

32 scorecards gave 84 shortlisted actions and 288 distinct terminal labels
(counted within each root). The exact seven-turn solver evaluated 20,424
deduplicated boundary states within roots plus 64 independent cold checks.
The verifier reproduced all 168 action-panel means from the terminal labels.

| Phase | Selected | Train BP per contested position | Held-out BP per contested position (approx. 95%) |
|---|---:|---:|---:|
| Opening | 2 of 16 | +0.04250 | −0.01859 [−0.05545, +0.01827] |
| Middle | 3 of 16 | +0.04548 | +0.02255 [−0.01843, +0.06354] |

The largest apparent opening opportunity, stopping to take a full house
with 4-4-4-6-6 rather than rerolling the sixes, flipped from +0.581 on the
selection panel to −0.301 on holdout. In the middle, rerolling the twos from
2-2-5-5-5 rather than scoring the full house remained positive (+0.315),
but the similar full-house decision with 5-5-6-6-6 fell to −0.057.
These are conditional estimates for their exact scorecards, not a rule for
all full houses. Both aggregate holdout intervals include zero.

The new labels make it possible to train on differences between scorecards
rather than awarding a fixed credit to override frequency. The selected
per-position rule is **not** reliable enough, nor is it deployable without
access to the correct continuation values. No whole-game performance claim
or new policy. The natural next test is a model trained on disjoint complete
scorecards, using these labeled branches to propagate predicted deltas and
fresh entire games for any candidate that survives local validation.
