# Uncertainty-weighted paired scorecard residual

Research only, not a policy change. The training sample combines the original 72 card-pairs and the eight first-pass reference card-pairs. The second reference sample is not fitted. The calculation uses one mean continuous label per card-pair; never one observation per suffix. Whole training cards are omitted by the serialized starting scorecard in the cross-check. Fresh game seeds are distinct. One training row shared a fresh board despite different seeds; it was excluded by board key before fitting, leaving 79 training scorecards.

Both ridge fits use the same aftercard feature contrasts, ridge penalty 0.25, and a fixed BPIV prior (v1 difference plus 0.15 for Sixes → Choice). The weighted arm uses bounded inverse label variance: clamp(0.10 / (0.04 + estimated variance of the paired mean), 0.5, 2). The rule evaluates only the preselected two scoring actions and changes from v1 only when predicted advantage exceeds 0.05 BP. The frozen v2 comparison is valid only when its chosen category is among those two actions.

The generator selects 12 distinct natural known-dice stop positions before measuring returns. It uses 32 common suffixes per arm per root for each of two disjoint seed blocks. The first fresh block is retained for auditing, not used to fit or tune; the second is the control. Between the root and the exact seven-turn boundary, rollout decisions and random suffixes are fixed across arms. Dice are already known at these roots. Intervals describe sampled card means, not paired whole-game effects.

Reproduce from this directory:

```sh
bash run_weighted_aftercard_control.sh >/tmp/weighted-control.json
node weighted-aftercard-fit.mjs /tmp/weighted-control.json
```

## Results

The 12 held-out cards gave RMSE 0.368 BP for v1 BPIV and the fixed prior, 0.300 for the unweighted model and 0.302 for the weighted model. Leave-one-card-out RMSE was worse for both fitted models (0.382 and 0.377) than for the fixed prior (0.354). Weighting did not change any fresh actions relative to the unweighted fit.

In opening, all six choices matched v1 and frozen v2. In midgame both fitted models switched twice: +0.597 on Choice instead of Fives (also in frozen v2), and −0.339 on Fours instead of Full House (seed 940601046). Both missed frozen v2's +0.677 Fives switch. Across the midgame panel, fitted decisions were +0.043 BP/card vs v1 (nominal 95% −0.200 to +0.286) and −0.169 BP/card vs frozen v2. These small conditional panels do not establish population performance. No policy change. The fit was repeated byte for byte on the same recorded exact-tail control inputs.
