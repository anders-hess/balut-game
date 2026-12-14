# Does an open scoring slot improve the last-roll recommendation?

**Question.** At a contested last-roll stop or one-/two-die hold, is the v1
Big Point estimate missing an option to leave a Number or Choice slot open
and reject a weak later result? Predict the *action difference*, not a
terminal scorecard's total value. Don't convert a successful isolated quota
calculation into a claim of whole-game optimality.

## Frozen design

- For any afterstate calculate exact isolated success probabilities for
  Fours, Fives, Sixes and Choice: forced use of the remaining slots versus
  up to two extra independent dedicated turns where an outcome can be
  skipped. Choice maximizes the sum by retaining sixes and rerolling the
  others; a die's probabilities for 1–5 and 6 have integer weights 25 and
  91 out of 216. Number-row probability uses the corresponding Binomial
  result. Bellman states are (looks remaining, slots open, points needed).
  The current action's first die outcome probabilities are exact, and
  terminal weights sum to 36. The future-turn assumptions do not model
  competition between rows; this is a predictor, not a bound for Balut.
- Four signed features: Number forced success and skip premium, Choice
  forced success and skip premium. Each is in isolated Big Points. Fit
  residual to v1 action gap on the previous independent 64-path panels,
  giving each scorecard one vote. Ridge 0.35, no intercept. Fit once before
  fresh labels. Forced-only features form an ablation. A switch must exceed
  +0.04 BP; no selection on fresh labels. Coefficients in order:
  forced-only [0.0769664, 0, 0.1354641, 0], skip [0.0425816, 0.1611519,
  0.0890336, 0.1690643]. Fresh roots 924101000+, fresh suffixes 924201000+.
- Eight fresh roots per opening/midgame × v1 stop/hold cell. The 64 held-out
  branches share random dice through a frozen continuation policy, with
  the common exact seven-turn solver. Scorecard-level bootstrap for gap
  error. A model with no useful switches or no credible quality gain is
  not a whole-game candidate; if the screen passes, run disjoint paired
  whole games before discussing adoption. Comparisons are restricted to
  contested positions, not occurrence estimates for all game situations.

Run the fresh panel with `local-field-premium-panel.mjs <exact-binary>`;
pass the already-committed `local-stop-hold-impact-results.json` and the
fresh panel JSON to `local-field-premium-fit.mjs`.

Exact binary build:
```sh
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_BEFORE_ROLL -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE \
  research/oracle-v58/exact-boundary-batch.cpp -o /tmp/oracle-premium-exact
```
The raw panel checks every terminal branch weight and independently checks
two cold exact boundary scores per root; the fit utility independently
reconstructs both reported action estimates from the terminal means and
the aggregated integer numerators.

## Fresh result: better pooled estimates, no policy change

| Sample | Contrasts | v1 error (RMSE BP) | Forced only | With skip option |
|---|---:|---:|---:|---:|
| Opening | 33 | .13131 | .12832 | .12391 |
| Middle | 31 | .13663 | .13424 | .13110 |
| Pooled | 64 | .13392 | .13122 | .12744 |

Pooled skip model minus v1 RMSE was −.00647 BP, bootstrap 95%
[−.01248, −.00013]. The opening [−.01572, +.00348] and middle
[−.01558, +.00206] separately remain uncertain. The forced-only pooled
delta interval was [−.00497, −.00042]: the panel does not establish that
the skip premium itself beats the forced-only ablation. Neither model
switched any of 32 boards at the preregistered +.04 gate. The one board
whose predicted order flipped if the gate is ignored had best predicted
+.0393; independent continuation estimated +.0310 [−.0397, +.1016].
Do not lower the threshold after seeing the results. No policy loss
occurred because nothing was changed; per-board gap predictions can still
be wrong. No whole-game test or adoption. 28,322 exact shared endpoints
plus 64 cold checks. Good lead for estimated impact display only pending
independent replication, not support for a new best-action rule.
