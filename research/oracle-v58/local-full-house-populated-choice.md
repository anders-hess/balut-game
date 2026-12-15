# Midgame Full House versus a populated Choice row

Follow-up to the vacant-Choice study. Choose t12–21 positions with positive scores in both rows, an unspoiled Full House row, 1–3 Choice slots open, a Choice score of 20–24, and an unfinished Choice threshold that remains arithmetically reachable after taking the Choice score. Classify required average on the remaining Choice slots as near (at most 25, including closed immediately) or stretched (greater than 25, at most 30). Take first two cases per incumbent and stratum, at most one case per seed. Comparisons are against the frozen v2 score for the position, not against v1 or whole-game averages.

The 2,048 new prefixes contained enough cases for both Full House quotas, but no eligible incumbent Choice. All four cases had 2–3 slots; none immediately closed Choice. We used 32 screen and 128 separate paired control continuations per root, with the same frozen policy and exact final seven turns on both forks. There were 1,278 exact endpoints across batches and 16 cold agreement checks.

| Required average | Choice alternative score | Estimated final BP change | Upper bound (mean + 2.5 SE) |
| --- | ---: | ---: | ---: |
| 27 | 23 | −1.270 | −0.958 |
| 26.5 | 22 | −1.321 | −0.988 |
| 24.5 | 24 | −0.501 | −0.249 |
| 24 | 24 | −0.482 | −0.301 |

All controls agree with the frozen policy; zero candidates. This does not cover last-slot or immediate-close choices, the reverse switch, or all possible scorecards. End the category micro-screen here and direct the next pass to a different area rather than adopting a new blanket rule.

Run `node research/oracle-v58/local-full-house-populated-choice.mjs /path/to/exact-boundary-batch` with the exact-seven integer build.
