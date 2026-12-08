# Tenth-turn holdout and real recovery calls

Use 64 disjoint V1 game streams (812212100 through 812212163). The
tenth-to-last choice is solved with a 250,000-state limit and 16-second
timeout. On a failure, replay the actual complete V1 turn with that
stream's dice, then attempt the first decision of the next turn with
150,000 states and a 12-second timeout. If that still caps, play the
ninth-to-last turn as V1 and attempt eight with 100,000 states and a
12-second timeout. No capped result masquerades as an exact value.

| Measured stage | Exact on actual attempts | Median call | Other timing |
|---|---:|---:|---:|
| Ten turns left | 49/64 | 4.84 s | 7.91 s p95 |
| Nine after a ten-turn cap | 13/15 | 3.23 s | 4.42 s max |
| Eight after two caps | 2/2 | 1.67 s | 2.04 s max |

There were no timeouts. Latencies are for the solver calls in eight
concurrent offline workers; the next turn's latency does not occur
during the current turn. Every observed capped trajectory recovered
an exact recommendation by eight, but only one realized V1 path
per root was probed. This does not certify nine-turn coverage on
every possible continuation, worst-case latency, or player-device
responsiveness. The ten-turn cap still spends seconds before
returning control to V1 on many of the harder roots.

As a separate expectation comparison, on the 49 exact positions the
tenth turn was strictly better than V1 on 45, with mean +0.07478 BP
(including +0.04149 after the first decision). Both arms use the
same *unbounded exact nine-turn continuation* in that comparison.
Across all 64 the marginal expectation is +0.05726 BP when both
arms play the same baseline on capped positions. That number is
not an estimate of the full resource-bounded policy. All 18 audited
score-successor numerators matched an independent cold turn-start call.

Reproduce with `bash run_nine_turn_expectation.sh --ten-recovery`;
audit the [archived results](ten-turn-recovery-results.json) with
`node nine-turn-expectation.mjs --ten-recovery --frozen` (the three
earlier frozen fixtures are unchanged). Next test whether a cheap,
board-only admission rule can skip expensive failed ten-turn calls
without losing too much exact coverage. No live app changes.
