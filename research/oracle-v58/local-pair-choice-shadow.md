# Can the value of a remaining Choice slot improve midgame rerolls?

After exact-gap-matched game states disagreed, this tests a different discriminator: the effect of each hold on the projected ability to finish Choice after the current score. The fixed proxy is 1 if already at 100, 0 if impossible at 30 per open slot, otherwise logistic of the remaining gap around 24 per slot with scale 5 times the square root of the slot count. This is an uncalibrated ranking proxy, not a probability estimate. Projected Choice is weighted over exact reroll and frozen immediate scoring outcomes. A projected plus-minus-pair gain >0.02 in nominal Choice Big Points predicts keeping the extra, <-0.02 predicts pair only, and the rest are neutral. Cutoffs and scoring function are frozen before running the comparisons.

The 2,048 new prefixes are separate from the prior experiment. Screen only middle-game incumbents that keep the extra threshold die, with Choice still open below target. Select by seed/turn hash, up to 5 per predicted sign and 2 neutral, at most one per game. The sample is intentionally stratified; it does not estimate full-game lift. Each selected root uses 40 new paired future streams, exactly weighted 216 vs 36 current dice outcomes, then the same frozen policy and exact final seven turns. 5006 distinct boundary boards summed per root; 75 cold integer values checked. Earlier continuation values and action gaps are estimates.

Incidence: predict-plus 52, neutral 88, predict-pair 2. Among 7 sampled non-neutral positions, 3 predictions had the wrong point-estimate sign, 1 with a nominal interval wholly in the opposite direction. These intervals are descriptive and not adjusted for multiplicity.

| Seed | Rounds remaining | Pair / singleton | Prediction group | Choice proxy delta | Final BP delta | Approx. 95% |
|---|---:|---|---|---:|---:|---:|
| 932301692 | 12 | 6 / 5 | predict-pair | -0.08890 | -0.04477 | -0.08815, -0.00138 |
| 932302470 | 13 | 5 / 6 | predict-pair | -0.17187 | -0.06541 | -0.19815, 0.06733 |
| 932302237 | 14 | 6 / 5 | predict-plus | 0.02296 | -0.00076 | -0.05037, 0.04886 |
| 932302784 | 13 | 6 / 5 | predict-plus | 0.02852 | 0.06242 | 0.03273, 0.09211 |
| 932301847 | 18 | 6 / 5 | predict-plus | 0.02145 | -0.06968 | -0.12671, -0.01264 |
| 932302191 | 15 | 6 / 5 | predict-plus | 0.02357 | -0.00958 | -0.09284, 0.07368 |
| 932301890 | 16 | 6 / 5 | predict-plus | 0.20007 | 0.00415 | -0.04696, 0.05525 |
| 932301723 | 12 | 5 / 6 | neutral | 0.00590 | 0.19812 | 0.11075, 0.28549 |
| 932302754 | 13 | 6 / 5 | neutral | 0.01897 | 0.05543 | 0.03223, 0.07863 |

No policy change. If the single-row proxy misranks materially, use a joint afterstate value rather than tuning these cutoffs to the same scorecards.

Run: `node local-pair-choice-shadow.mjs /path/to/exact-boundary-batch > local-pair-choice-shadow.json`.
