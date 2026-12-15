# Replication: last reroll with a high pair and one extra die

Four middle-game scorecards from the earlier screen are reconstructed by seed and round: both directional drop nominees, a retain control, and the inconclusive position. Each uses 96 new paired future streams. Each additionally gets a matched position from 1,536 disjoint prefixes, with 40 fresh future streams. Matches have the same pair face, singleton face and pair-plus incumbent; within that pool minimize differences in round, open slots and remaining number-row gap, without consulting outcomes. This deliberately is not a randomly weighted game sample.

For 2-die and 3-die rerolls, 36 and 216 immediate outcomes are weighted exactly. Equivalent scoring outcomes are checked and coalesced. Continuations use the same frozen policy and exact 7-turn tail. Verified 127 cold queries against batched exact values, 8881 unique endpoints summed per root. Differences are estimates for the earlier game, not proofs; intervals are nominal, unadjusted.

| Seed | Match for | Turns | Number gap / open slots | Keep extra minus pair only (BP) | 95% interval |
|---|---|---:|---|---:|---:|
| 931901905 | original | 17 | sixes: 66/3; fives: 65/4 | -0.10022 | -0.14229, -0.05815 |
| 931901961 | original | 18 | sixes: 66/3; fives: 55/3 | -0.07166 | -0.13471, -0.00861 |
| 931901996 | original | 14 | sixes: 0/0; fives: 40/2 | 0.07199 | 0.02381, 0.12017 |
| 931902113 | original | 13 | fives: 25/1; sixes: 66/3 | -0.04467 | -0.09430, 0.00495 |
| 932201439 | 931901905 | 16 | sixes: 66/3; fives: 55/3 | 0.03694 | -0.01227, 0.08616 |
| 932201205 | 931901961 | 18 | sixes: 60/3; fives: 55/3 | -0.06480 | -0.13889, 0.00928 |
| 932201951 | 931901996 | 15 | sixes: 0/0; fives: 35/2 | 0.11988 | 0.07742, 0.16234 |
| 932201892 | 931902113 | 12 | fives: 25/1; sixes: 66/3 | 0.12391 | 0.06381, 0.18401 |

Dominant immediate scoring options, weighted by exact dice odds. These are policy choices after the roll, not estimates of the final threshold gain:

| Seed | Pair only | Keep extra |
|---|---|---|
| 931901905 | sixes 56%, choice 29%, fullHouse 9% | choice 56%, sixes 33%, fullHouse 8% |
| 931901961 | sixes 79%, choice 13%, fullHouse 7% | sixes 69%, choice 31% |
| 931901996 | straight 35%, fours 22%, choice 22% | choice 33%, straight 31%, fives 28% |
| 931902113 | fives 74%, choice 19%, fullHouse 7% | choice 53%, fives 47% |
| 932201439 | sixes 46%, choice 44%, fullHouse 9% | choice 64%, sixes 28%, fullHouse 8% |
| 932201205 | sixes 86%, choice 13%, fours 0% | sixes 69%, choice 31% |
| 932201951 | straight 35%, fours 31%, choice 25% | choice 44%, straight 31%, fours 17% |
| 932201892 | fives 81%, choice 19%, balut 0% | choice 53%, fives 47% |

Both original drop effects repeated, but one matched estimate reversed and neither fresh match established a drop gain. The sixes-closed retain control repeated and its matched position also favored retaining the extra five. The final two rows have identical rounded category frequencies after keeping the extra, yet different expected action values at similar number gaps. Neither the immediate category mix nor the number gaps alone identifies a safe switching rule.

A general rule needs a discriminator that transfers to fresh scorecards and then a paired whole-game gain. No policy change in this pass.
