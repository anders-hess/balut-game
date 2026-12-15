# Opening confirmation: bank a high Full House or reroll its pair?

Revisit the prior exploratory stop nominee, seed 931301043 (t25, three fives and two sixes). Find fresh controls in 1,024 outcome-blind opening prefixes where the baseline held precisely the triple (face 4–6), the pair was a genuine different pair, and banking would earn at least 25 Small Points in an available, unspoiled Full House row. Keep the three nearest distinct controls based on dice faces, turn, and remaining slots (Fives and Full House), not on continuation results.

Use 144 fresh future-roll streams for the fixed nominee and 64 per control. Each stream averages all 36 last-roll outcomes exactly in the reroll arm and pairs its subsequent rolls with those in the bank arm. The samples are independent of past tests. Final seven turns are exact and identical in methods on both arms; continuation before that is still an estimate for the frozen strategy. Intervals use independent future streams as the sample units. This is local confirmation and a transfer check, not a population-wide test.

Run `node research/oracle-v58/local-opening-full-house-high-bank.mjs /path/to/exact-boundary-batch` with the exact-seven integer build.

## Results (bank minus reroll)

| Seed | Dice composition | Turns left | Big Points | Approximate paired 95% interval |
| --- | --- | ---: | ---: | --- |
| 931301043, nominee | 55566 | 25 | +0.544 | [+0.266, +0.823] |
| 931501440, nearest | 55566 | 23 | +0.150 | [−0.354, +0.654] |
| 931501030 | 55566 | 22 | +0.233 | [−0.083, +0.549] |
| 931501328 | 66655 | 22 | +0.142 | [−0.186, +0.470] |

The nominee replicates with a 2.5-SE lower bound of +0.189, above +0.04. Under the frozen continuation, banking gains +0.937 conditional on the 20/36 non-house/non-four/non-five outcomes and loses −1.526 conditional on five of a kind (1/36). These effects are estimated, not exact. The three control estimates agree in direction but are individually uncertain; this does not establish a transferable rule.

Five qualifying roots were found in 1,024 scanned control prefixes, three selected by matching. 2,463 exact endpoints, 36 cold checks and 144 forced reroll/post-roll agreements. No adoption. Next test an outcome-independent frozen 55566-only opening rule wherever the existing model rerolls the pair, measuring occurrence and paired whole-game gain with same exact-seven tail; keep it separate from a broad high-house rule.
