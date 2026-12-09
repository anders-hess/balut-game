# Which later decisions caused the fast policy's losses?

This diagnostic replays the same 32 solved boards and the same two policies as the later-proxy study: two adaptive turns, and agreement between the one- and two-turn models for score-to-score replacements only. V1's first action and the exact ten-turn continuation are unchanged throughout.

After V1's first hold, enumerate the ordered outcomes of the first reroll. For each outcome, split the difference from V1 into two terms:

1. At one roll left, switch from V1's action to the candidate action, but use V1 for final scoring if rerolling.
2. On the final rolls reached by that candidate action, switch from V1's scoring choice to the candidate's choice.

This telescopes exactly to the full change. A second-roll event uses its ordered probability; a final event is weighted by its probability under the candidate action, not the baseline path. Each category/score or hold transition reports its signed contribution to expected final Big Points, not its conditional value when it occurs. Multiple positive and negative transitions can offset one another. The exact integer sum for each board and policy must match the pinned prior benchmark.

The boards were selected by solver capacity, not sampled to measure generalization. This attribution can generate a testable hypothesis; it does not by itself validate any new override rule.

Reproduce with `bash run_eleven_turn_later_attribution.sh`. Verify frozen arithmetic with `node eleven-turn-later-attribution.mjs --frozen`.

## Results

The ledgers sum exactly to all 64 pinned results (32 boards × two policies). The two-adaptive-turn policy's overall +0.00629 BP/board came from **−0.00298 BP** with one roll left and **+0.00927 BP** at final scoring. Restricting to score-to-score agreements gave **−0.00039 BP** one roll before scoring and **+0.00610 BP** at final scoring, or +0.00572 net. Positive final-scoring averages do not make those changes uniformly safe.

- **Worst board, seed 812300709:** the two-turn model lost −0.12268 BP (−0.04560 penultimate, −0.07708 final). Agreement-only scoring lost −0.12393 BP entirely on the final roll. Its four largest losses switched Sixes 24 to Choice 25–28; those mutually exclusive events collectively occurred on 15.43% of continuations and contributed −0.10605 BP, about 86% of the net loss. The board already has 54 in Choice with two blanks and 12 in Sixes with three blanks. Filling Sixes 24 puts 36 in the category, leaving 42 needed over the two remaining slots; deferring Choice preserves its flexibility.
- **Second-largest loss, seed 812300726:** final-roll Sixes-to-Choice substitutions again explain much of the loss. For scoring-only agreement the entire −0.02340 BP came at final scoring; the four largest such switches contribute −0.02010 BP.
- **Other loss modes:** board 812300737 lost on replacing a completed Full House score with Choice; the two-turn model also lost on 812300724 solely through stop-versus-reroll choices. A single narrow adjustment cannot explain all errors.

A concrete next experiment is to test preserving V1's high-specificity score when the fast model tries to divert it into a still-flexible Choice slot, using distinct exact boards, threshold-opportunity comparisons, and a baseline that keeps all other actions untouched. The mechanism and a gate's transfer are still hypotheses. No policy adopted.
