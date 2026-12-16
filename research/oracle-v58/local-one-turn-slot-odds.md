# Exact one-turn threshold odds as a feature for saving a slot

Start with two positive scores, neither earning category Big Points immediately. The threatened Choice or number row has exactly one empty cell, is arithmetically reachable before scoring, and would become impossible if scored now. The rival keeps both rows reachable. Unlike the prior reachability-only test, compute the exact chance of closing the threatened row if a single fresh turn were dedicated to it. The integer DP uses all distinct holds and roll weights, with a binary hit objective, not expected raw score. Checked number rows against the closed form binomial: each die has 91/216 chance of seeing the required face in up to three independent rolls if hits are kept. Choice 30 is independently checked by the all-sixes identity. Exact isolated odds are not the probability that a player actually pursues or completes the row under a multi-field strategy.

Freeze two odds bands, high at least 25%, else low. Scan 3,072 new prefixes; up to three per phase, incumbent preserves/concedes, and odds band, selected by hash, one scorecard per game. Score 25 in Choice excluded. Each selected pair uses 64 disjoint fresh future streams, common adviser to the exact seven-turn continuation, and exact normal scoring for both current actions. 2296 unique tail boundary boards summed across roots, 36 cold parity checks. Final action differences are estimated, not exact or whole-game lift.

| Group | Positions | Distinct games |
|---|---:|---:|
| middle-already-preserves-high | 438 | 314 |
| middle-already-preserves-low | 534 | 424 |
| middle-incumbent-concedes-low | 329 | 317 |
| opening-already-preserves-high | 20 | 16 |
| opening-already-preserves-low | 22 | 22 |
| opening-incumbent-concedes-low | 26 | 26 |

| Seed | Group | Turns | Threatened row | Need | Dedicated one-turn chance | Rival minus incumbent BP | Approx. 95% |
|---|---|---:|---|---:|---:|---:|---:|
| 933501980 | middle-already-preserves-high | 13 | choice | 23 | 66.31% | -2.78279 | -3.01565, -2.54993 |
| 933501182 | middle-already-preserves-high | 21 | fours | 8 | 69.88% | -2.92599 | -3.26065, -2.59134 |
| 933504036 | middle-already-preserves-high | 18 | fives | 10 | 69.88% | -2.46721 | -2.72051, -2.21391 |
| 933503297 | middle-already-preserves-low | 19 | choice | 27 | 18.69% | -0.57958 | -1.01210, -0.14706 |
| 933503309 | middle-already-preserves-low | 18 | fours | 16 | 10.44% | -0.76635 | -1.14328, -0.38942 |
| 933501143 | middle-already-preserves-low | 13 | fives | 25 | 1.33% | 0.34131 | 0.13091, 0.55171 |
| 933503611 | middle-incumbent-concedes-low | 16 | fours | 20 | 1.33% | -0.73807 | -1.03250, -0.44363 |
| 933502127 | middle-incumbent-concedes-low | 14 | sixes | 30 | 1.33% | -0.88690 | -1.30574, -0.46806 |
| 933501903 | middle-incumbent-concedes-low | 16 | choice | 29 | 4.26% | -0.15873 | -0.53087, 0.21341 |
| 933501532 | opening-already-preserves-high | 23 | choice | 24 | 54.31% | -1.86300 | -2.33234, -1.39365 |
| 933502479 | opening-already-preserves-high | 23 | fours | 12 | 35.48% | -1.90218 | -2.28632, -1.51804 |
| 933502758 | opening-already-preserves-high | 23 | fours | 8 | 69.88% | -2.35688 | -2.71947, -1.99429 |
| 933502842 | opening-already-preserves-low | 23 | fours | 20 | 1.33% | -0.14618 | -0.46013, 0.16776 |
| 933501574 | opening-already-preserves-low | 22 | choice | 27 | 18.69% | -1.79725 | -2.31347, -1.28104 |
| 933502041 | opening-already-preserves-low | 23 | fives | 20 | 10.44% | -0.66270 | -1.25964, -0.06576 |
| 933504054 | opening-incumbent-concedes-low | 23 | fours | 20 | 1.33% | -1.03930 | -1.38082, -0.69779 |
| 933503083 | opening-incumbent-concedes-low | 22 | fours | 20 | 1.33% | 0.17729 | -0.21522, 0.56980 |
| 933503243 | opening-incumbent-concedes-low | 22 | fours | 20 | 1.33% | -0.96695 | -1.38132, -0.55257 |

Among 6 incumbent concessions, 0 alternative-preserve gains and 4 losses have nominal intervals excluding zero; in the high band (0 tested), those counts are 0 and 0. Balanced quotas and individual intervals are descriptive. No adoption without fresh replication and a paired whole-game gain.

Run: `node local-one-turn-slot-odds.mjs /path/to/exact-boundary-batch > local-one-turn-slot-odds.json`.
