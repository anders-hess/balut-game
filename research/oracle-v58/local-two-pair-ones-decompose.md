# What makes releasing the low pair worthwhile?
17 December 2026 (Copenhagen). Research only. A previous 24,576-game run found a small average gain from holding only sixes. An independent downside audit identified one 12-turn state with an estimated −0.0815 BP. This pass tests which score decisions account for differences.

## Method
Reuse four diagnostic boards and the first four different boards by seed with 12 turns left, two Sixes slots and a still-attainable Sixes bonus more than 30 points away. For the latter four, select by board and seed, not original win/loss; they are unused positions from the earlier policy-evaluation cohort, not a new random whole-game sample. Reconstruct the switch and enumerate 216 vs 6 equiprobable rerolls. Use 96 fresh paired continuations per board from distinct blocks at 936301000 + 1024 × root ID. Score with the same frozen policy and exact final seven turns. 11,828 exact boundary states, 168 exact cold checks.

Attribute the delta to the category chosen after each roll (with scratches separate). For each paired future, center the terminal value of each outcome on the expected value of keeping both pairs for that same future before weighting by outcome probability. Sum category differences to the total; checked exactly with integer arithmetic. The decomposition depends on this anchor and is diagnostic, not causality. Within-turn outcome frequencies are exact; continuation values are estimates.

## Results
* The previous downside state was again negative, −0.0167 BP, but its 95% interval now crosses zero [−0.0713,+0.0379]. The two independent sets of 96 futures pooled give −0.0491 BP, approximate interval [−0.0914,−0.0067], unadjusted for selecting this particular board.
* On that board, neither hold scores Choice on any reroll outcome. Loss from Full House routes (−0.0802 BP) is not offset by more Sixes (+0.0564), Balut (+0.0144) and Fives (−0.0072). Releasing the pair scores Sixes 183/216 times, compared with 4/6 keeping both.
* On all four matched boards, dropping the ones scores Choice on 51–78 of 216 rolls; keeping both never does. Centered Choice contributions are +0.060 to +0.097 BP. Overall estimates +0.037 to +0.078 BP, three nominally positive at 95%. Two have exactly the same Sixes row as the adverse board. Those contrasts are inconsistent with treating the Sixes deficit alone as a reliable gate.
* Other three diagnostic boards also have Choice escape routes, 51–81/216 for releasing vs none keeping both. The eight-board association is not a validated classifier: only one no-Choice board here and four diagnostic cases selected previously for unusual results.

## Decision
No rule adopted or deployed. A mathematically motivated candidate for a fresh test is to permit the switch only when exact last-roll analysis reveals an additional route to an eligible positive Choice score under the frozen continuation. Compare it with the original rule and unchanged policy on independent full-game seeds. Do not select thresholds after looking at the held-out results.

Run `node research/oracle-v58/local-two-pair-ones-decompose.mjs <exact-boundary-batch-binary>` with the same integer exact-tail configuration as the prior audits.
