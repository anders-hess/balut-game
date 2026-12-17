# A shared scorecard correction anchored to v1

The previous standalone scorecard predictor sometimes discarded useful
information from the existing policy. Keep the v1 advantage as a prior and
learn only its residual. For an action, average successor features over
its final-roll dice outcomes, after applying the frozen v2 score action.
Predict the Big Point correction with the difference of those feature
vectors. Independently reconstruct the v1 immediate action estimates from
v1's own final-roll policies, and check that this reconstructs the original
v1 recommendation's value. Both rollout arms use the frozen score policy;
only the tested stop or hold changes.

- Use the 36 existing paired hold/stop training roots only. Fit a ridge
  model with weight 0.25, shrink its output by 0.5 and switch only when
  the resulting advantage exceeds or equals 0.05 BP. Do not select
  coefficients or thresholds using the new suffix labels.
- Screen 256 fresh prefixes from 939201000. On the final reroll, compare
  banking and all one-die rerolls, whenever the v1 choice is among those
  actions. Keep the baseline on ties. Compare to the prior unshrunk scorecard
  model as a separate comparator. This is a restricted action family.
- Audit up to five roots per phase, prioritizing actual residual switches
  and then diversity across fields and hands. Lock roots and actions before
  evaluation. For each of 16 fresh common suffix paths, average all six
  current die values and use the exact seven-turn solver after the shared
  frozen continuation. No changes to the game policy from this pilot.

Run with the usual exact seven-turn boundary helper:
```sh
node research/oracle-v58/residual-card-v1.mjs /path/to/exact-boundary-batch
```

## Results

The residual triggered on 4/685 eligible opening decisions and 13/1,103
eligible middle decisions. The standalone after-score prior differed at
10/685 and 84/1,103, respectively. Ten selected cards used 777 exact
boundary endpoints; the residual changed nine of those cards and all nine
changes had negative point estimates under the shared continuation.

| Phase | Selected cards | Residual vs V1 (BP/root, nominal 95% interval) | Standalone prior vs V1 (BP/root) |
|---|---:|---:|---:|
| Opening | 5 | −0.376 [−0.909,+0.156] | +0.066 |
| Midgame | 5 | −0.302 [−0.370,−0.233] | −0.159 |
| Both | 10 | −0.339 [−0.593,−0.085] | −0.046 |

The worst case was choosing to reroll one die while holding 2-6-6-6 on
2-2-6-6-6 rather than banking Full House 22 (seed 939201008). In the candidate
this looked like +0.072, but the paired estimate was −1.453 Big Points
[−2.178,−0.729]. These are intentionally sampled disagreement cases, not
an estimate of average game effect, and the per-root interval is nominal.

**Reject the residual.** Do not change the app or weaken the score policy.
The failure is consistent with the earlier ranking audit. A small additive
scorecard adjustment, even anchored to the deployed action value, did not
model the opportunity to bank an already valuable category well enough.
Future work should first model or measure the value of these options with
an explicit, stronger continuation, not tune the same residual margin on
these ten cards.
