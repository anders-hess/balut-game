# Factorial attribution of opening and middle scoring model performance

Rather than testing another narrow rule, isolate the lift already earned by the frozen research model. Run five score-only policies on 2,048 new shared dice schedules: V1, V1 plus the frozen bridge (8–11 rounds left), bridge plus opening (22–28), bridge plus middle (12–21), and the combined research baseline (both). No new rule, altered stop/hold policy, or Choice 25 experiment is introduced. An earlier category choice can still change all subsequent decisions by changing the observed card.

Both arms of every comparison use the same mathematically exact last seven rounds. This makes the reference a V1-guided hybrid, not a head-to-head against the deployed V1 endgame. Expectations before the exact solver are estimated across complete paired dice schedules. Assert identical boards when no intervention fires. Batched integer tail values cover 4845 unique endpoints summed per worker; 112 cold evaluations matched. Interaction is (both − middle) − (opening − bridge), computed per game before summarizing. Intervals are approximate and unadjusted.

| Contrast | Expected final BP/game | Approx. 95% | Higher / lower / tied games |
|---|---:|---:|---:|
| bothVsV1 | 0.22713 | 0.16747, 0.28680 | 1111 / 537 / 400 |
| bridgeVsV1 | 0.04498 | 0.03331, 0.05664 | 402 / 117 / 1529 |
| openingOnBridge | 0.07422 | 0.02826, 0.12019 | 485 / 277 / 1286 |
| middleOnBridge | 0.12648 | 0.08325, 0.16971 | 748 / 409 / 891 |
| openingWithMiddle | 0.05567 | 0.00789, 0.10346 | 450 / 306 / 1292 |
| middleWithOpening | 0.10793 | 0.06582, 0.15004 | 680 / 421 / 947 |
| interaction | -0.01855 | -0.05338, 0.01628 | – / – / – |

## Diagnostic: common first scoring differences

The most frequent first category swaps in the combined arm are reported below. The outcome is still the **whole combined policy vs V1**, not a causal estimate of an individual swap; all later choices are free to differ. Use this only to nominate frequent routes for separate controlled tests, not to change recommendations.

| First route | Games | Conditional mean final BP gap |
|---|---:|---:|
| opening:sixes→choice | 582 | 0.38208 |
| middle:sixes→choice | 456 | 0.27292 |
| middle:fives→choice | 154 | 0.22565 |
| opening:fives→choice | 115 | 0.34425 |
| bridge:sixes→choice | 111 | 0.17067 |
| opening:fours→fives | 37 | -0.06503 |
| bridge:fives→choice | 34 | -0.06612 |
| middle:fours→fives | 34 | 0.15354 |
| middle:fives→fours | 29 | -0.17800 |
| middle:sixes→fours | 21 | 0.31553 |
| middle:fives→sixes | 17 | 0.78663 |
| opening:fives→fours | 16 | 0.25394 |

Run: `node local-phase-factorial.mjs /path/to/exact-boundary-batch > local-phase-factorial.json`. Research only; no rule or live change.
