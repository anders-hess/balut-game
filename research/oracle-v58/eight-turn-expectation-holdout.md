# Independent replay of the exact eighth-turn gain

We froze the [eighth-turn expectation method](eight-turn-expectation.md),
then tested 128 disjoint seeds (812142700 through 812142827). V1 played
through the first 20 turns. The test stopped at the first roll of turn 21 and
compared optimal play in that whole turn against V1 in that whole turn.
Both sides get exactly optimal play for the final seven turns. The comparison
integrates all future dice outcomes rather than sampling final scores.

| Start cohort | Exact mean extra BP | Strictly better | Tied |
|---|---:|---:|---:|
| Original 96 | +0.06795 | 90 | 6 |
| Independent 128 | **+0.07637** | 115 | 13 |
| Pooled 224 | +0.07276 | 205 | 19 |

On the independent cohort, the nominal interval across starting positions
is +0.06271 to +0.09003 BP. The first choice accounts for +0.02018, while
later choices account for +0.05619 (74%). The 122 positions where V1
rerolled first averaged +0.07973 BP; the six where it scored immediately
averaged +0.00797 BP, too few for a useful conclusion on that facet.
The largest single exact difference was +0.50741 BP.

All 128 roots solved exactly. The root-value call had a median of 1.34 s
and max 4.06 s in eight concurrent offline workers, with up to 103,901 states.
This timing excludes eighth-turn enumeration and excludes exporting the
whole-turn plan; it is not app/device latency. This is independent evidence
of expected gain, not a new experiment on realized full-game outcomes.
It advances the exact endgame but does not establish an opening or midgame
gain. Next quantify latency for the reusable full-turn plan and make its
performance practical before considering integration.

The V1 guide's first action matched the app engine on all roots and was
also checked along selected prefixes. The integrator checked 121,002
ordered post-reroll outcomes and 1,609 terminal category/score alternatives.
Run `bash run_eight_turn_expectation.sh --holdout`; check the
[frozen results](eight-turn-expectation-holdout-results.json) with
`node eight-turn-expectation.mjs --holdout --frozen`. The original
`--frozen` check still passes unchanged. The live app is untouched.
