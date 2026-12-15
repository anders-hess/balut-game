# Exact last-roll weights for banking Full House in the opening

Audit the previous best stop nominee and two contrasting positions. For each of 48 fresh future-roll streams per root, compare the banked score against an equal-weight average of all 36 ordered outcomes of rerolling the pair, holding the triple. The frozen policy picks the score after the reroll; later dice and the exact-seven solver are identical across arms. Confidence intervals use the 48 paired future streams, not 1,728 allegedly independent last-roll/future combinations per root. This is exact integration over the next roll and estimated continuation value before the exact boundary, not a fully solved opening decision.

| Seed | Incumbent | Bank minus hold, Big Points | Approximate 95% interval |
| --- | --- | ---: | ---: |
| 930901086, target | Hold three fives | −0.074 | [−0.561, +0.413] |
| 930901028, control | Hold three fours | −0.474 | [−0.824, −0.124] |
| 930901002, control | Bank Full House | +0.351 | [−0.060, +0.762] |

Target direction reversed from the previous estimate (+0.134 for banking); still too uncertain to claim the other choice is strictly better there. Neither control points to a switch. On the target, banking gained an estimated +0.171 conditional on the 20/36 non-house/non-four/non-five outcomes (all score Fives15), but lost −0.365 conditional on four of a kind (10/36) and −2.168 on five of a kind (1/36). The weights are exact; these conditional Big Point effects are estimates. One control used native frozen Choice25 decisions after specific dice outcomes; no new Choice25 rule was tested or adopted.

There were 1,187 deduplicated exact endpoints, 18 cold agreements, and 108 explicit comparisons of a forced reroll with its equivalent post-roll position. No policy change. A useful next test is a less drastic one-die reroll holding the triple and one die from the pair; it changes the upside and the floor and admits similarly exact chance weights.

Run `node research/oracle-v58/local-opening-full-house-stratified.mjs /path/to/exact-boundary-batch` with the exact-seven integer build.
