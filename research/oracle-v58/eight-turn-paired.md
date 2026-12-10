# Exact play one turn earlier

This paired offline experiment isolates the eighth turn from the end. On
each of 96 consecutive, previously unused game seeds, the baseline and the
candidate use V1 for turns 1–20 and the same exact strategy on turns 22–28.
On turn 21, the baseline uses V1 while the candidate solves all legal choices on
the first roll and retains the optimal action sets for the later rolls.
Thus it is the entire extra turn, not simply the first roll, that is
optimized. An exact tie keeps the V1 move. If the eighth-turn solver reaches
the state or time limit, the entire extra turn falls back to V1. Unexpected
errors fail the test, as does a resource failure in either common exact tail.

All policies use the same seeded dice indexed by turn and roll. The audit
checks that the earlier moves match, that an unchanged eighth turn implies
identical play afterward, and that subsequent eighth-turn decisions use the
same exact plan. First-choice regret is an expected point difference under
optimal continuation, not a realized full-game gain.

## Results

- 96/96 eighth-turn plans solved, with median 1.38 s and max 3.89 s
  for the plan including validation. The largest used 80,316 states.
- The candidate changed play in 59 games: 35 first choices changed,
  and in another 24 only a later choice changed. The 170 later decisions
  were served by the exact plans, with no new solve.
- First-roll improvement versus the V1 move averaged +0.01806 expected
  BP over all 96 starting positions, assuming exact continuation after
  that first move. It is not the measured value of the full turn.
- Realized outcomes: seven exact turns beat V1 by +0.3125 BP/game
  (25 wins, 60 ties, 11 losses). Eight beat V1 by +0.2396 BP/game
  (26 wins, 55 ties, 15 losses). The isolated eighth-turn difference
  was −0.0729 BP/game (7 wins, 81 ties, 8 losses; nominal interval
  −0.268 to +0.122). This noisy realized comparison does not contradict
  the exact optimality of the solved choices or establish a negative
  expected effect. It does not justify switching.
- Next: estimate the marginal value without final-game dice noise by
  comparing the exact policy to V1 through just the eighth turn, with
  the same mathematical final-seven value at every scoring outcome.

Reproduce with `bash run_eight_turn_paired.sh`. The output is JSON;
`node eight-turn-paired.mjs --frozen` checks the stored rows and aggregate.
All timing is offline with eight parallel game blocks, not device latency.
No gameplay defaults, live app, or deployment changed.
