# Does an exact-trained hold model transfer under unchanged scoring?

Use the frozen 31-feature category/slot model trained on mathematical best hold contrasts at five turns; coefficients, proper holds and +0.05 BP margin are unchanged. The original model predicts the best scoring category separately for each result of the last reroll and averages the associated scorecard value. This experiment builds a single ablation with no refitting: use the **same frozen value model**, but for every possible result, feed it the category V1 would actually enter. Both average all final-roll multisets using exact counts and both keep V1 if their predicted gain is below +0.05 BP. This distinguishes changing the assumed category in the prediction from actually changing it in play.

Fixed seeds 4259041000 through 4259041143, 48 per phase at eight, 16 and 24 turns remaining. At the second roll, change only which dice to retain if V1 already chose to roll. Require the recorded V1 choice to match the application entry point. Ineligible games and no-ops remain in the denominator with zero policy effect; no replacements or selection by disagreement. Do not mix the three horizon estimates.

- **Eight turns:** at changed roots solve every relevant aftercard exactly for the remaining seven turns. Compare each nominated hold and baseline by integrating the exact last-roll distribution, primarily with the V1 final scoring category for all arms. Also report the optimal-scoring sensitivity: exact best score choice for each final roll with the same exact tail. This distinguishes the hold value from the category policy. Conditional root effects here are exact.
- **Sixteen and 24:** evaluate both nominees and baseline with 24 matched independent dice streams per root, V1 until seven turns remain, then the exact optimum. The observed root and whole-cohort values here are estimates, not mathematical optimality certificates for midgame or opening.

The scorer implementation must reproduce all 54 hold IDs from the earlier eight-turn transfer fixture before the new study. Dice weights sum to the common denominator for every legal hold. The solver uses exact integer tails throughout, with first-batch cold parity for each worker and byte-identical replay of the first two study roots. The nominal paired intervals are over roots, not individual continuations; the experiment is one change per game, not a repeatedly applied policy test.

```sh
bash run_forced_category_hold_transfer.sh /tmp/forced-category-hold-transfer
```

Research only; no app or policy adoption.

## Results (held out)

Gain over V1 per original start, keeping V1's final-category policy in evaluation, with nominal root-level 95% intervals. No-op/ineligible starts count as zero. Each row has 48 starts.

| Turns left | Eligible | Original frozen model | V1-category-aligned model | Holds changed (original / aligned) |
|---|---:|---:|---:|---:|
| 8 | 46 | +0.0028 [−0.0003, +0.0059] | +0.0031 [−0.0014, +0.0076] | 5 / 2 |
| 16 | 34 | +0.0003 [−0.0254, +0.0260] | −0.0055 [−0.0256, +0.0145] | 12 / 6 |
| 24 | 40 | −0.0451 [−0.1077, +0.0176] | −0.0137 [−0.0669, +0.0394] | 13 / 4 |

At eight turns, crediting both holds with exact optimal final-roll category scoring instead raises the original model's gain to +0.00535 [+0.00043, +0.01027]. With V1's unchanged categories the improvement is smaller and the interval includes zero. This confirms that hold recommendations compared with optimal continuation need not yield the same payoff under deployed scoring. At 24 turns the aligned model changed fewer holds and lost less on average than the original, but neither a gain over V1 nor an improvement over the original was established: aligned minus original +0.0313 [−0.0091, +0.0718]. No adoption.

The runner verified 1,544 exact tail values plus 183 cold parity values. All 54 archived original choices reproduced before the new study. First two measurement records reproduced byte-identically. For the next substantive model, train only contrasts where both arms use the real scoring policy, with both a phase-matched calibration cohort and a fresh whole-game test; do not lower the margin based on these 144 starts.
