# A fixed-schedule mathematical prior for early scoring decisions

Single category choice, conditional on V1 already deciding to enter the dice. Opening is defined here as 24 turns remaining (after four turns), and midgame as 16. Legal scratches stay in the candidate set, unlike the previous positive-only direct-model experiment. This does not change or test when to stop or what to hold.

For every open category, the existing solver calculates the exact expected final Big Points of a restricted policy: after the forced score, dedicate one turn to every remaining slot. Each such turn uses the exact three-roll distribution of its category-specific policy. Convolution implements both category thresholds and the bonus based on total Small Points. The result is a **feasible lower bound** on optimal game value for that choice; differences of such lower bounds do **not** bound the optimum gap. The restricted schedule neglects switching focus during later turns. The new model predicts the gap to V1 as this mathematical prior plus an additive fitted correction for that omitted flexibility. Fit the correction on scorecard differences and paired hybrid continuation minus the schedule gap, rather than asking a direct regression to learn all the game mechanics.

Freeze three competitors with the same minimum predicted improvement of +0.10 BP and ties retaining V1: raw schedule, unanchored ridge with identical features and training labels, and anchored schedule plus ridge correction. Both fits use lambda 0.08 and root-equal weights (each root splits its weight among challengers). Prespecified cohorts: 64 training starts (even/odd phase) at 4258961000, and 96 fresh test starts at 4258962000. All roots and all legal category afterstates enter training. Eight paired continuations per training root and 16 fresh paired continuations per test root. Each continuation uses unchanged V1 until seven turns remain, then the exact integer solver at that boundary. Different roots use disjoint streams; methods share them within a root. Only unique selected actions are checked on test, and no-change roots contribute exact zero intervention effect without an endpoint query. Intervals use root-level deltas, and do not account for results selected across research runs.

```sh
bash run_schedule_residual_pilot.sh /tmp/schedule-residual-pilot
```

The runner freezes coefficients before eval and compares a shard's first endpoint batch with a cold exact replay. The first two roots in each cohort must reproduce byte-for-byte; the train data hash is in the model. The evaluation is one decision followed by V1 plus exact seven, not a whole-game result or a proof for the early decision. This is a research-only alternative; adoption requires separate fresh replication and a whole-policy test.

## Results: no adoption

Paired expected BP per start vs V1; approximate 95% intervals across 48 starts per phase (96 pooled).

| Turns left | Fixed schedule | Direct ridge | Schedule + fitted correction |
|---|---:|---:|---:|
| 24 | −0.001 [−0.003, +0.001] | −0.042 [−0.096, +0.011] | −0.031 [−0.075, +0.012] |
| 16 | +0.001 [−0.022, +0.024] | +0.000 [−0.035, +0.036] | −0.006 [−0.039, +0.026] |
| Pooled | +0.000 [−0.011, +0.012] | −0.021 [−0.053, +0.011] | −0.019 [−0.046, +0.008] |

The anchored model changed 9/96 recommendations, 7 involving a scratch; the mean delta vs direct ridge was +0.002 [−0.008, +0.013]. It did not improve on V1 or the fixed schedule. The negative point estimate was concentrated on scratch decisions, but that breakdown is exploratory and does not retrospectively license a new gate. The worst anchored recommendation was −0.816 expected BP under the sampled continuation. The fixed schedule switched only three times, so its near-zero result does not establish broadly good rankings.

Verified 3,424 training and 464 evaluation endpoints under the exact final-seven solver, plus 224 and 60 cold checks respectively; no approximate fallback. The archived results and frozen coefficients suffice to audit the reported paired estimates; the training labels and model are reproducible from the script. Do not tune a margin or scratch gate on these 96 starts. For a substantially different next test, construct explicit tradeoffs for scratches at earlier phases using counterfactual continuation panels and exact endpoints. Test frozen choices against V1 on new starts before attempting any whole-policy adoption.
