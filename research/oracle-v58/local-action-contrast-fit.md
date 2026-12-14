# Last-roll action-level correction

The prior terminal-scorecard model fitted individual afterstate values and
then propagated their errors into comparisons. This experiment fits the
**paired difference in final Big Points between two actual actions**, after
subtracting the score difference v1 already predicts. This fits only a small
signed correction to the original action ranking. Action features are stop
versus continue, number of dice changed, the opening interactions with those
features, and original BPIV gap. The ridge penalty is 8 with one total weight
per scorecard; the prospective switch threshold is +0.04 BP.

Training uses the independent 64-path panel of the existing 24 contested
roots. Evaluation is on new stratified roots and disjoint future streams.
Both directions use exact last-roll outcome weights and the same expanded
scoring continuation and exact final seven turns. These conditional results
are not estimates of action frequency in complete games. We bootstrap entire
roots, not individual correlated option comparisons. A negative screen is
not promoted into a full-game policy.

```sh
ORACLE_CONTRAST_FRESH=1 node local-stop-hold-impact.mjs /tmp/oracle-exact > /tmp/contrast-fresh.json
node local-last-roll-teacher-check.mjs /tmp/contrast-fresh.json
node local-action-contrast-fit.mjs local-stop-hold-impact-results.json /tmp/contrast-fresh.json
```

## Independent screen

24 fresh scorecards, 45 comparisons and 20,606 distinct endpoint
evaluations. The exact branch weights and both suffix-panel means were
recomputed by the verifier. On the independent 64-path reference:

| Segment | v1 error (RMSE BP) | Corrected error | Corrected − v1 (root bootstrap 95%) |
|---|---:|---:|---:|
| Opening | 0.132 | 0.129 | [−0.029, +0.017] |
| Middle | 0.154 | 0.161 | [+0.002, +0.010] |
| Pooled | 0.143 | 0.145 | [−0.007, +0.010] |

No action crossed the +0.04 threshold (0/24 contested roots); no changed
decisions means no switched root and no realized downside to audit. Do not
infer a full-game gain from this: the challenger did not pass its screen, and
was not promoted to full-game testing. Keep v1 for these decisions. A next
test should condition on scorecard opportunity (e.g. whether a later hit
saves an otherwise wasted row), rather than phase and dice count alone.
No app, draft PR or deployment changes.
