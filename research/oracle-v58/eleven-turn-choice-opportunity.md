# How much is it worth to leave Choice open?

Test an explicit scorecard-dependent opportunity cost instead of categorically protecting Sixes. With V1's first action unchanged, keep the same later scoring policy that requires agreement between the one- and two-adaptive-turn feasible schedules. Look only at its **final-roll** switches from scoring Sixes to scoring Choice. Optionally require the following confirmation: after taking either score, play the next **two** turns optimally for the same fixed-schedule objective, then assign each remaining slot its own category-focused turn. Keep V1's Sixes score if the resulting estimated advantage of taking Choice is zero or negative.

The old depth-two model adapts only one turn after the score. Both models compute exact expectations for their respective restricted continuations, yielding lower bounds on the optimal value of each score, but **differences between lower bounds are not themselves certified gaps**. Comparison to true values uses the common optimal ten-turn continuation after the score. The audit measures gap error over distinct board/action pairs and exact probability-weighted change per board under the veto. It only computes the extra adaptive estimates for reached Sixes/Choice pairs.

The 38 capacity-solvable boards are reused from the prior independent scoring-guard cohort. This is diagnostic evaluation, not another independent randomized holdout or evidence across whole games. A small full-horizon Bellman position checks the new recursion independently; each evaluated restricted score value must be at least its depth-two value and no greater than the true successor value. The unguarded scoring policy must replay its pinned exact expected score.

Reproduce with `bash run_eleven_turn_choice_opportunity.sh`. Verify frozen summary with `node eleven-turn-choice-opportunity.mjs --frozen`.

## Results

The fast policy nominated 47 distinct Sixes-to-Choice switches on 14 of the 38 boards. The extra adaptive turn reduced mean absolute gap error from **0.3226 to 0.3086 BP** (4.3%), but neither model corrected the sign on any of the **17 exactly adverse** switches. The three-turn model still assigned positive value to every proposed switch, so the veto changed nothing. Its largest gap error was 0.944 BP. The median restricted-table build took 214 ms offline, excluding the eleven-turn solve used only for validation.

The new recurrence matched the independent exact solver when it covered all remaining turns; every tested deeper value respected the lower-bound sandwich. This strengthens the distinction between estimating the value of a specified strategy and correctly ranking the actions under optimal future play. Simply adding one adaptive turn while leaving the same fixed-schedule tail does not make the decision safer. Do not adopt this gate; investigate a different continuation model or exact pairwise certification rather than paying for a fourth level of the unchanged approximation.
