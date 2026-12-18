# Does a scratch in Balut sacrifice useful flexibility?

This observational comparison follows an unsuccessful whole-game scratch override. Before measuring outcomes, enumerate legal scoring actions on natural final rolls from 2,048 new games. Build three strata: frozen v2 takes a positive score, a scratch is within 0.25 BPIV, and Balut can be scratched; the same with Balut closed; or frozen v2 itself scratches Balut and a different scratch is legal. The BPIV margin is a sampling filter, not an expectation that values differ by 0.25 BP.

Select up to two distinct seeds per stratum and phase, prioritizing different reference categories. Preselect one alternative scratch using the archived shared continuation model plus the prior ceiling/flexibility correction; do not use outcome data to choose the action. That alternative can be Balut or another open field. Compare against frozen v2 on eight common screening and 24 independent control paths. Once the score is recorded, both arms play the same frozen policy with paired draws and are evaluated by the same exact last-seven continuation. Current dice are known at each root. v1's choice is recorded; counterfactual outcomes are only computed for the frozen v2/alternative pair. Contrasts across strata are observational and cannot isolate a causal category effect. No promotion without a whole-game result.

```sh
bash run_scratch_destination.sh >/tmp/scratch-destination.json
node scratch-destination-report.mjs /tmp/scratch-destination.json
```

## Results

The census found 10,099 opening and 17,132 midgame final rolls. Balut was available in 3,838 and 6,295 eligible positive-score cases and closed in 1 and 80. Frozen v2 already scratched Balut with another scratch available in 932 and 2,021 cases.

Eleven cards met the predeclared panel design. The alternative averaged +0.013 BP/card in opening [−0.192,+0.219] and −0.002 in midgame [−0.064,+0.061]. The four selected cards with Balut available all tested a Balut scratch; the mean was +0.120 [−0.076,+0.315]. When Balut was already the baseline scratch, moving that scratch elsewhere averaged −0.062 [−0.150,+0.026]. No individual control interval excluded zero. The least favorable card averaged −0.188 BP for scratching Fives instead of Balut (seed 942702717); that card's interval was [−0.607,+0.232]. These selected cards do not establish systematic overvaluation of Balut scratches and do not overturn the negative whole-game result. No adoption.
