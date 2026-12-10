# Holdout: preserve a strong Sixes score over Choice

Freeze the scoring-only agreement policy from the later-turn benchmark. Then add one protection: **at final scoring only**, when V1 wants to score at least 18 in Sixes, the two proxies agree on Choice, and Choice has at least two open slots, keep V1's Sixes score. All other decisions are identical. These thresholds were fixed before testing on the new boards. They describe a hypothesis from the preceding exact attribution, not an optimality certificate.

Sample 48 new first-roll positions with eleven turns left from contiguous V1-played prefixes, using a seed range disjoint from the discovery cohort. Apply the 500,000-state exact budget before evaluating outcomes. For solved positions, hold V1's first action fixed and enumerate the rest of the turn for V1, the unguarded scoring-only agreement policy, and the same policy with the new guard. All use the identical optimal ten-turn continuation. An independent one-reroll policy using those exact successor values reproduces the solver's exact value after V1's first action on every solved board.

Triggered state counts are distinct reachable final dice histograms under the guard, not game or roll probabilities. Expected gains use exact integer probabilities and are compared for both guarded vs unguarded and guarded vs V1. Across-board summaries are conditional on this solver's capacity; they are not whole-game gains or representative of capped states.

Reproduce with `bash run_eleven_turn_choice_guard.sh`. Verify frozen summary and guard boundaries with `node eleven-turn-choice-guard.mjs --frozen`.

## Results

The exact solver resolved 38 of the 48 new boards; ten reached the state cap. The exact policy-table check passed on all 38. Retaining V1's first action but playing the rest of the turn optimally was worth +0.04163 BP/solved board.

| Remaining-turn policy | Avg. exact gain vs V1 | Improved / worse / tied | Worst case |
|---|---:|---:|---:|
| Scoring agreement, no guard | +0.00875 BP | 29 / 5 / 4 | −0.09653 BP |
| Scoring agreement with Sixes guard | +0.00928 BP | 28 / 4 / 6 | −0.07536 BP |

The guard fired on ten boards. Compared with the unguarded proxy, it helped on two, hurt on eight, and averaged only +0.00053 BP across the 38 solved boards. One rescue (+0.09653 BP on seed 812364030) drove the positive average; without that board the difference was −0.00206 BP. A general Sixes-over-Choice preference therefore does not transfer reliably, even though it removes a specific large loss.

The underlying scoring-only agreement again wins on more boards than it loses, but still loses on individual positions and shows no established whole-game gain. Keep it research-only. The next comparison should test whether estimating the actual opportunity cost of using a flexible slot can capture more than categorical guard rules, and assess it on new exact positions. No production changes.
