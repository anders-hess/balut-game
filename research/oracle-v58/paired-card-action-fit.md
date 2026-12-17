# Fit shared scorecard value to decision differences across rolls

The score-only fit did not transfer to stop/hold decisions. Here the same
scorecard feature function is fitted directly on differences between
decisions with different dice-outcome distributions.

For each action use the feature vector after the frozen score decision. For
a reroll, average those vectors over all final roll multisets with exact
integer weights; a stop has one successor. A single linear value function
then predicts the difference between the two weighted vectors. The program
checks that the weighted evaluation and the evaluation of the weighted
vector agree with the prior model to 1e-10. This is not an exact solution of
the remaining game: the continuation function is still an estimate.

- Natural one-reroll-left positions come from new seed range 938201000 onward,
  without a specific dice motif. Hash by prefix into phase, decision type,
  and train/test, choose a position before measuring outcomes, and keep at
  most one position per seed and distinct scorecard. Balance phase and type.
- Compare the V1 timing/hold with either a different hold or the opposite
  timing decision. Sample among the three highest-valued alternatives from
  the frozen prior, or all if fewer. No requirement that the prior favors
  switching. This is a fixed set of possible comparisons, not a result for
  unrestricted all-action policy selection.
- Label each contrast with 32 common future draws under the same frozen
  scoring and V1 stop/hold continuation plus a common exact last seven turns.
  The suffix draws are disjoint from position seeds.
- Compare the frozen score-only fit with a fit on new action labels and a
  joint fit giving equal total weight to the new action training set and
  the prior scoring training set. Fix ridge strength to 0.25 and the switch
  margin to 0.05 BP before reading outcomes. Compare held-out prediction
  losses and local decision values. Separately check against the archived
  score holdout; it is a regression gate, not fresh evidence of generalization.

Build the existing exact seven-turn helper, then run:
```sh
node research/oracle-v58/paired-card-action-fit.mjs /path/to/exact-boundary-batch
```

## Results and decision

60 paired positions (36 fit and 24 held out), 1,920 paired paths and
3,013 within-root distinct exact boundary endpoints.

| Fit | Held-out action RMSE | Chosen alternative gain vs retaining v1 (BP/root) | Archived score RMSE |
|---|---:|---:|---:|
| Prior score-only | 0.208 | +0.004 [−0.018,+0.025] | 0.379 |
| Action-only | 0.372 | −0.050 [−0.103,+0.003] | 0.491 |
| Joint score and action | 0.212 | +0.004 [−0.018,+0.025] | 0.403 |

The joint fit made exactly the two same switches as the prior on these 24
contrasts. Its paired gain in squared error versus the prior was
−0.0016 BP² [−0.0133,+0.0101]. Timing prediction was directionally more
accurate (RMSE 0.167 vs 0.185), but it nominated no timing changes. The
action-only fit nominated six changes; one midgame hold change lost
0.409 BP at seed 938201061. The joint fit also nominated the previously
identified harmful scratch on the archived score holdout. These are local,
nominal intervals, not a fully deployed test.

Keep existing scoring, holds and stops. A small direct training set did
not make the current linear continuation function outperform its prior,
and the action-only fit got worse. For the next experiment improve label
quality and coverage before re-fitting: explicitly average a one-die
reroll over its six outcomes with common later innovations, include bank
as the deterministic comparator, and check whether that removes enough
label variance to discriminate candidate continuation models. Keep
different dice values and phases in the same design rather than promoting
a single pattern.

Refit from compact archived labels and exact-weight feature vectors:
```sh
cd research/oracle-v58
node paired-card-action-fit.mjs --refit paired-card-action-fit-results.json paired-card-action-fit-train.json paired-card-action-fit-test.json
```
