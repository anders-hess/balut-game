# Last-reroll pilot using the frozen scorecard value model

At positions where v1 rerolls with one roll left, enumerate every legal hold
and every final roll multiset using the exact dice probabilities. Value each
result by applying v1's score action and evaluating the resulting scorecard
with the frozen linear model. Change the hold only if the challenger leads
v1 by at least 0.10 estimated Big Points. The current-turn roll average is
exact for these learned leaves, not an exact solution for the position.
Neither the decision to stop nor the final scoring category is overridden.

On 1,024 new paired streams (812430000–812431023) use the same four-turn
exact endpoint as the [scoring decision audit](afterstate-score-decision-types.md).
No tuning on this set.

| Window | Changed streams | Mean final BP vs v1 | Nominal 95% interval |
|---|---:|---:|---:|
| 22–24 turns left | 204 | −0.04754 | −0.10656 to +0.01148 |
| 15–18 turns left | 381 | +0.01974 | −0.03746 to +0.07694 |
| Both | 501 | −0.03549 | −0.11425 to +0.04327 |

No variant adopted. Accurate dice probabilities alone did not turn the
scoring model into a better hold policy. This model was trained on category
choices after the same roll, not on the different future roll distributions
created by holds. Next, gather paired hold labels directly: use the same
roller innovations for the baseline and challenger with common v1
continuation and an exact tail, and separate training, model selection, and
test seeds. The present pilot is not evidence that v1 holds are optimal.

From the repo root:
```bash
node research/oracle-v58/afterstate-last-hold-checks.mjs
bash research/oracle-v58/run_afterstate_score_phase_games.sh --last-hold
```
The checks compare weighted expectations to exhaustive ordered outcomes,
verify legal choices, and the runner checks that only allowed holds changed.
