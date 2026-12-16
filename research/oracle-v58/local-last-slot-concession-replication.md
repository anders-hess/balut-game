# Replication: conceding a last number slot with 1.33% dedicated chance

Reconstruct seed 933501143 at 13 rounds left, where Choice 24 kept the Fives threshold reachable while Fives 10 would have used the last cell and given up the bonus. The original advantage estimate for conceding was +0.34131 BP; this evaluation uses 128 entirely new paired futures. It also examines disjoint near-matches selected from 3,072 new midgame prefixes: Choice is the incumbent, the contested number target needs five matching dice in one open cell, and either legal score earns zero Big Points now. No Choice 25. Select four Fives matches and up to two each for Fours and Sixes based on rounds remaining, Choice gap/slots, Choice score, and matching dice count, before seeing any test outcomes. Each match uses 64 paired futures.

The exact one-turn dedicated probability of rolling five matching dice with optimal keeping is (91/216)^5, or 1.3272%. This is not the probability of achievement under the whole game's strategy. Future trials use the same frozen policy and final seven turns solved exactly. 1219 unique tail boundary boards summed across roots, 20 cold integer parity checks. Final BP gaps are estimates conditional on the continuation policies.

Fresh eligible positions by field: fives 89 in 70 games, fours 45 in 41 games, sixes 62 in 51 games. Among 8 matched roots, 1 favor conceding on point estimate and 0 have a positive nominal interval. The panel is not representative of game frequency or a whole-game estimate.

| Seed | Rounds | Number row | Choice / number score | Choice gap / open cells | Concede minus preserve BP | Approx. 95% |
|---|---:|---|---|---|---:|---:|
| 933501143 | 13 | fives | 24 / 10 | 77 / 3 | 0.20326 | 0.06659, 0.33994 |
| 933701043 | 12 | fives | 24 / 10 | 75 / 3 | -0.40027 | -0.68174, -0.11880 |
| 933701784 | 12 | fives | 23 / 10 | 76 / 3 | -0.17765 | -0.37851, 0.02322 |
| 933702791 | 12 | fives | 26 / 10 | 77 / 3 | -0.57730 | -0.79384, -0.36075 |
| 933701219 | 12 | fives | 23 / 10 | 74 / 3 | -0.00508 | -0.16726, 0.15710 |
| 933701940 | 13 | fours | 23 / 8 | 72 / 3 | -0.18372 | -0.38733, 0.01989 |
| 933703678 | 13 | fours | 24 / 4 | 76 / 3 | -0.42675 | -0.61290, -0.24059 |
| 933702755 | 13 | sixes | 24 / 12 | 76 / 3 | 0.21041 | -0.10895, 0.52977 |
| 933703603 | 13 | sixes | 26 / 12 | 76 / 3 | -0.59927 | -0.80904, -0.38951 |

Intervals are descriptive, unadjusted. No adoption; the narrow odds criterion needs an independent transferable rule and a positive paired whole-game gain.

Run: `node local-last-slot-concession-replication.mjs /path/to/exact-boundary-batch > local-last-slot-concession-replication.json`.
