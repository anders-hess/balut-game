# Whole-game test of the narrow opening Full House27 stop rule

Freeze a single rule before reading results: with 22–28 turns left, one reroll remaining, a 55566 roll, an open unspoiled Full House row, and an incumbent hold of exactly three fives, bank Full House27. Do not change any other opening, midgame, or endgame decision. The scope follows the previous same-state confirmation, not a threshold generalization to other dice.

Use 8,192 new paired fair streams (931701000 onwards) to measure game-level change against frozen research v2, including zeros when the rule never fires. The first 2,048 streams, chosen by seed offset before scoring, also compare both research policies directly with v1. All arms finish using the same exact-seven policy; the final expectation conditional on the prefix is evaluated exactly, while uncertainty is across prefixes. We omit exact solver calls only when the two v2 histories are asserted equal and the seed is outside the v1 comparison subset. The rare changed-only estimate is descriptive, not a whole-game result; no variant is deployed.

Run `node research/oracle-v58/local-opening-full-house-whole-game.mjs /path/to/exact-boundary-batch` with the exact-seven integer build.

## Results

The rule fired in 18/8,192 games (0.22%, once per 455 games in this cohort), exactly once in each switched game. Relative to frozen v2: **+0.00086** Big Points per game, approximate paired 95% interval **[−0.00064, +0.00236]**. Of the 18 changed games, 12 had a higher conditional final expectation, five lower, and one tied. Changed-only mean +0.391 [−0.287, +1.068]. Largest trajectory loss was −3.208 at seed 931704763; this is not a same-state estimate.

In the 2,048 prespecified v1-comparison streams, research v2 and the bank candidate both beat v1 by +0.258 BP/game to three decimals (intervals roughly [+0.197, +0.319]); this does not demonstrate an incremental gain for the stop rule. 3,686 exact endpoints across chunks, 32 cold checks. No adoption. Because the rule rarely fires, a follow-up can evaluate the full set of encountered roots with fresh paired continuations weighted exactly over all 36 last-roll outcomes and separate uncertainty across scorecards from uncertainty across dice after a fixed scorecard.
