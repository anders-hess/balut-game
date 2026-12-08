# The expected value of the exact eighth turn

The [96 paired games](eight-turn-paired.md) gave a noisy realized difference
of −0.073 Big Points for eight versus seven exact finishing turns. The
direction of that sample is not the direction of the expected difference.

On the same 96 starting scorecards and first rolls, this audit integrates
all ordered first-reroll outcomes and all exact multinomial last-reroll
outcomes under V1. It values each resulting scorecard with the mathematical
seven-turn solver. Independently, the integer Bellman solver evaluates
optimal play with eight turns left. Both share the same seven-turn objective
and denominator after padding; their difference is exact on each input.
Physical dice ordering is preserved when a V1 tie can change the hold.
There is no sampled future dice noise in these numbers.

| Comparison | Mean exact difference across the 96 inputs |
|---|---:|
| Make the whole eighth turn optimal, instead of using V1 until seven | **+0.06795 BP** |
| Optimize the first action, assuming optimal continuation in both arms | +0.01806 BP |
| Keep V1's first action but optimize the later rolls instead of V1 | +0.04989 BP |

90 of 96 starting positions improve strictly, and six tie; the maximum
improvement is +0.29746 BP. About 73% of average exact regret is after the
first action, so trying only an exact first-roll move would leave most
of the value of the turn on this cohort. The cohort covers naturally
reached V1 prefixes but is the same one used in the paired comparison,
not an independent holdout. This is not a new whole-game realized result,
an opening/midgame claim, or a measurement on the player's device.

The run checked 73,836 distinct ordered post-reroll outcomes and 1,266
terminal category/score alternatives (summed across boards). The frozen
check also independently enumerates an order-sensitive test policy and
matches all 96 first-action gaps to the earlier run.

Reproduce with `bash run_eight_turn_expectation.sh`; validate the
[frozen results](eight-turn-expectation-results.json) with
`node eight-turn-expectation.mjs --frozen`. No app change.
