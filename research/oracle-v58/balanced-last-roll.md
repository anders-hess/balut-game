# All-hold screening across four natural hand shapes

Freeze one root per phase and multiplicity pattern (one pair, two pair, five distinct, exactly three of a kind with distinct kickers). Scan the frozen prefixes of 64 games starting at 940001000 at the last reroll with 22–27 or 12–21 turns left. Select distinct game seeds. Before measuring values, prioritize new bank categories, open-category sets and 15-point bands of the open sum categories' remaining threshold gaps; break selection ties by hash. This balanced panel describes these eight decisions. It does not weight them by natural incidence.

Compare one common bank (using frozen scoring) and every distinct legal hold, including releasing all five dice. For each hold enumerate ordered replacements in physical slot order, keeping the first matching copies of duplicate dice. Determine the frozen score action before coalescing by category and small-point result on the same starting card. All integer multiplicities sum to 7776. On each suffix a scored successor has one shared value across all holds. Subsequent rolls are sampled under identical physical innovations with V1 hold/stop, archived frozen scoring, and common optimal exact-seven tail. This is a rollout value for the aftercard, with no hand-specific adjustment.

Screen all actions on four paired suffixes per root from 940101000 + 128i. Retain the incumbent on numerical ties and require at least +0.06 predicted BP for a switch. Freeze every root's choice before running the 16 independent control suffixes from 940201000 + 128i. Identical choices have exact zero difference. Each nonempty exact batch series checks the first boundary card against a cold solver. Root intervals use paired suffixes. Phase intervals below reflect only suffix uncertainty conditional on the four selected roots, using independent panel variances and Welch t degrees of freedom.

From this directory run `bash run_balanced_last_roll.sh > /tmp/balanced.json` and `cmp /tmp/balanced.json balanced-last-roll-results.json`.

| Seed | Phase | Dice | V1 | Frozen choice | Actions | Control BP |
|---|---|---|---|---|---:|---:|
| 940001012 | opening | 34542 | 2345 | 2345 | 24 | 0 |
| 940001019 | opening | 26332 | 2233 | 236 | 18 | -0.1137 |
| 940001035 | opening | 21453 | bank straight 15 | bank straight 15 | 32 | 0 |
| 940001053 | opening | 61663 | 666 | 666 | 16 | 0 |
| 940001026 | midgame | 56512 | 55 | 55 | 24 | 0 |
| 940001048 | midgame | 65652 | 5566 | 5566 | 18 | 0 |
| 940001010 | midgame | 45362 | bank straight 20 | bank straight 20 | 32 | 0 |
| 940001017 | midgame | 14445 | 444 | 444 | 16 | 0 |

Opening: -0.0284 BP per panel decision [-0.1003, +0.0434].

Midgame: +0.0000 BP per panel decision [+0.0000, +0.0000].

 180 actions overall.

The only switch was the opening two-pair root. The estimated gain fell from +0.502 BP in screening to −0.114 BP in control (nominal paired 95% interval −0.378 to +0.151). The largest negative individual suffix difference was −0.932 BP. All midgame choices coincided, so the policy contrast on those specific roots is exactly zero. Both five-distinct hands happened to be completed straights. Across the panel the remaining gap to the Fours threshold ranged from 16 to 44 when open, and the Choice gap ranged from 48 to 100. No candidate advances to whole-game testing from this pilot.
