# Calibrating inexpensive eleven-turn alternatives against exact values

Take eight evenly spaced solved seeds from each memo-budget tier of the
40-root wide holdout. Recompute the exact reference: match archived root
state count, V1 first action numerator, and the optimum before evaluating
cheaper alternatives. This selects only known solvable roots, not an
unbiased coverage sample. Compare all legal first-roll actions, including
holds, scores, and scratches.

The inexpensive variants optimize one or two adaptive turns and then
play a fixed category-focused schedule. Their integer values describe
a feasible restricted policy, so each is a mathematical lower bound on
the optimal value of that action. They do **not** make differences
between two lower bounds into bounds or calibrated point predictions.
Check every lower bound against the exact numerator and measure
absolute error in the implied action difference versus V1's first move.

The simple agreement gate only replaces V1 if both variants have a
unique identical leader and both score that choice higher than V1's
under their own restricted continuations. This is a research candidate,
not a certificate or fitted threshold. Measure regret vs the true
optimum and improvement vs V1's exact first-action value. Those
differences condition on optimal future play; there is no whole-game
winning claim. Timing covers the feasible schedule evaluator only,
offline with eight parallel workers. No live changes.

## Results: valid lower bounds, unreliable move rankings

All 391 actions passed the exact lower-bound check for both variants.
Two adaptive turns reduced mean error in the implied difference vs
V1 from **0.163 to 0.133 BP**. Errors remained larger on scoring (0.298)
and scratching (0.333) than on keeping/rerolling (0.087). The absolute
restricted-policy values were still 2.81 BP below optimal on average
(two turns), so do not present them as predictions of optimal play.

| First-action choice | Exact best on | Mean exact regret | Better / worse than V1 |
|---|---:|---:|---:|
| V1 | 10/16 | 0.01140 BP | 0 / 0 |
| One adaptive turn | 11/16 | 0.02007 BP | 3 / 2 |
| Two adaptive turns | 11/16 | 0.02007 BP | 3 / 2 |
| Agreement gate | 11/16 | 0.02007 BP | 3 / 2 |

The variants picked the same leading move on this sample. The gate
changed five choices. It found more exact best moves, but lost
0.00867 BP vs V1 on average; one wrong switch cost 0.148 BP. Do not
adopt the gate. Median evaluator time was 12 ms for one adaptive turn
and 91 ms for two. Retain the lower bounds for certification if an
independent upper bound separates actions. For usable estimates,
calibrate paired simulation gaps on the same fixtures, with a
disjoint final evaluation before picking any policy.

```sh
bash run_eleven_turn_cheap_calibration.sh
node eleven-turn-cheap-calibration.mjs --frozen
```
