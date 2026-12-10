# Direct paired last-hold pilot

Run from the repository root:

```sh
bash research/oracle-v58/run_paired_hold_model.sh > /tmp/paired-hold-cloud.json
node research/oracle-v58/paired-hold-policy-checks.mjs /tmp/paired-hold-cloud.json
```

Each seed is assigned to opening (even offset, 22–24 turns left) or midgame
(odd offset, 15–18). Intervene once at the first eligible v1 reroll with one
roll left. A game without an eligible decision contributes zero. Later turns
follow v1 through the common four-turn optimal endpoint.

For each legal hold, integrate over every final roll multiset with its exact
probability, keeping v1's scoring decision. Evaluate every resulting scorecard
on the same sampled future dice, followed by the integer four-turn solver.
Subtract the v1 hold's value on that same future. The dice distribution and
conditional four-turn endpoint are exact. The intervening future is sampled.
The target is a paired difference in expected final Big Points.

Ridge regression fits these paired hold differences to differences in expected
scorecard features, weighting all alternatives together once per position.
Regularization is fixed at 0.08. The four thresholds are selected on a separate
seed block by mean paired difference, with the first threshold winning ties.
The disjoint final block evaluates only the selected policy. Conditional on
the fitted policy, uncertainty is measured across independent game seeds,
including unchanged games. Intervals are nominal normal approximations.

The fitted coefficients and selected threshold can be passed to
`choosePairedHold` with the same phase/first-decision restriction as the pilot.
