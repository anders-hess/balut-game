# Isolate the discarded pair's face without changing the scorecard

Use the ten cards from the prior last-Full-House-slot panel, including the original nomination. Replace just the low pair by either ones or threes. Preserve all positions in the ordered dice vector, the two sixes, the fifth die, the scorecard and the continuation policy. The fifth die is not 1, 3 or 6. These are controlled synthetic hands, not ten new natural positions. Check that the triple-reroll pattern when retaining only sixes is identical for both versions.

Compare three forced actions: hold just the sixes, hold ones with the sixes, and hold threes with the sixes. Use all 216/6/6 equally weighted ordered outcomes with frozen V2 scoring. The sixes-only arm is shared across the two counterfactuals. At each scorecard use 64 new paired futures (128 at the original 935402737) starting at 935801000 and the common exact final seven turns. Compared 12,686 exact endpoints with 181 cold matches.

On all ten scorecards the estimated value of retaining both pairs was higher with threes than with ones, by +0.026 to +0.066 final BP; nine nominal differences exclude zero. At the original card the estimated gain from dropping the low pair was +0.0476 [0.0158,0.0793] for ones and +0.0194 [-0.0085,0.0472] for threes. The same-card difference is +0.0282 [0.0082,0.0481]. Exact pattern odds are identical (2/6 for Full House with both pairs) but the scored hands and resulting scorecards differ.

This isolates one driver, not a payoff estimate for naturally occurring games. In the ten synthetic one-pair variants, dropping the ones had ten positive point estimates, six nominally clear; natural incidence, transfer and whole-game effect are not established. Next test untouched natural middle-game states with 1-1 plus 6-6, one unspoiled Full House slot and V1 holding both; contrast a three-pair-face control cohort separately. No new rule adopted.

Run: `node local-two-pair-face-effect.mjs /path/to/exact-boundary-batch > local-two-pair-face-effect.json`. Research only.
