# What optimal play after the first roll contributes at eleven turns

The earlier hybrid estimators mixed several effects: simulation noise, V1 decisions during the rest of the current turn, and V1 decisions in later turns. This audit removes sampling and holds the last ten turns exactly optimal under either current-turn strategy.

Use every exactly solved first-roll position from the 40-board wide preflight cohort. For each legal first action, force that action and compute two exact expectations:

1. **V1 later this turn:** enumerate the ordered outcomes of the first reroll and their exact integer masses, apply V1 on subsequent decisions of the same turn, and weight the successor scorecards by the optimal before-roll value with ten turns left. Ordering is preserved where V1's ties can depend on it.
2. **Optimal later this turn:** use the exact action numerator from the eleven-turn solver, optimizing every subsequent decision of the current turn as well as the final ten turns.

Both use the same denominator, `7776^32`. Scoring now must give identical values in both columns, and improving the continuation is not allowed to lower any action's value. Frozen V1 whole-turn, V1 first-action, and optimal numerators from the earlier preflight are independently checked for agreement on every board.

The best first choice with V1 playing the rest of the turn is chosen retrospectively from exact successor values. It is not a cheap candidate policy. These boards were selected by solver capacity, so results are not whole-game gains or representative of positions the solver caps out on.

Reproduce with `bash run_eleven_turn_within_turn.sh`; verify frozen summaries with `node eleven-turn-within-turn.mjs --frozen`.

## Results

- **799 legal actions on 32 solved boards**, including 93 scratches. Optimizing later decisions in the current turn improved 643 of the 799 action values; scored actions were unchanged.
- Keeping V1's first action but playing the rest of the turn optimally improved 31/32 boards, by **+0.03531 BP/board** on average. Replacing the first action as well added another **+0.03380 BP**, for **+0.06911 BP** in this exact comparison. Eighteen V1 first actions were already optimal given the optimal continuation.
- Retrospectively ranking first actions by their exact expectation while V1 would play the rest of the turn gave an optimal first choice on 28/32 boards, vs 18/32 for V1. It proposed 14 switches: 13 still improved under an optimal continuation and one lost **0.00431 BP**. Revalued gains averaged +0.03229 BP, with the largest single board accounting for roughly half the total. Computing these rankings still requires the exact ten-turn successor values; enumeration alone took 1.22 s median offline, excluding the eleven-turn solve.
- None of the eight previous nominees reversed sign merely by changing how the rest of the current turn is played with the exact ten-turn successor values held fixed. Choice 26 was already **−0.12467 BP** against holding two sixes with V1 playing the rest of the current turn, and fell to **−0.14799 BP** with optimal play for those later decisions. The erroneous positive estimates are not explained by this turn's V1 follow-through alone.

The evidence supports working on *later decisions within the turn*, not only first-roll ranking. For a practical offline candidate, optimize the rest of the turn against a cheaper shared scorecard value model, then assess its actual expected performance against V1 using exact ten-turn values where available. No production policy or live app changes.
