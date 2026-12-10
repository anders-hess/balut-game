# Learn the value of the scorecard left by a scoring choice

The target is better decisions, not reduced runtime. Implement a first research model for the scoring/scratch facet of early and midgame. At v1's actual scoring decision, compare all legal scores and scratches on that roll. The chosen scores create afterstates for the next turn. Features describe banked Big Points, distance to bonus thresholds, remaining category slots, progress, ability to finish a category, and scratched survival categories. Fit a ridge model on differences between the candidate and v1 afterstates with equal root weights. This pilot is deliberately not designed to improve holds, reroll timing or decisions outside V1-reached scoring positions.

Generate estimated targets by forcing each scoring decision and replaying the **same** dice streams for its continuation and v1's alternative. Continue with v1 until the last four turns, which are solved exactly before their first roll. The exact suffix removes the luck from those four rolls but does not make the entire target globally optimal. Fit on 80 roots with 64 continuation streams each. Freeze thresholds before evaluating 40 disjoint roots with 128 different streams per root. Score a switch only if the fitted model predicts at least +0.10 expected Big Points; this is a fixed test threshold, not a certificate. No speed requirement is imposed.

Average the paired estimated changes separately by phase, including zero on unchanged roots. Intervals are nominal and sensitive to small root samples and continuation-model bias. This is a one-decision study, not a whole-game result. A promising result would next have to survive a larger frozen holdout and full games with equal exact tails, separating opening and midgame switches. No changes to the game or default solver.

Reproduce with `bash run_afterstate_score_audit.sh`; verify frozen fit and validation with `node afterstate-score-audit.mjs --frozen`.

## Results

The pilot evaluated 801 legal scoring choices across 120 positions and used 65,229 distinct per-root exact boundary calculations. On the 20 opening holdout roots the trained model retained v1 in every case. On the 20 midgame holdout roots it switched three scoring choices; all three were positive under the sampled common V1-plus-exact-tail continuation. Including the 17 unchanged roots, the mean estimated gain was **+0.063 BP per tested position** (nominal 95% interval **−0.017 to +0.143**), so this is not yet a reliable win. One change contributed +0.769 BP in the sampled estimate and heavily influenced the result.

The next decision-quality test should run this frozen model on more disjoint midgame roots and replay phase-specific whole games against v1 with the same exact tail. Explore improvements to reroll decisions separately; do not infer them from scores and scratches. Keep the existing app unchanged.
