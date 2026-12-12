# Independent test: hidden Choice 25 vs exactly three Fives or Sixes

The earlier broad rule (at least three matching dice) was inconclusive across 1,024 starts. Its exploratory exactly-three subset favored Choice by 0.142 BP across 16 triggers; its four-Sixes subset did not. This test freezes the narrower rule before using any new data.

- One V1 stop from each of 2,048 new game prefixes, seeds 4259431000–4259433047, balanced across 15–18 turns left.
- Replace V1 scoring three Fives (15) or three Sixes (18) with Choice (25) only when Choice is legal and absent from the V1 display. V1 already considers it internally. No timing, hold, scratch, or other category changes.
- Use 64 new paired suffixes per trigger, V1 until seven turns remain, then the exact expected endgame value. Recheck four endpoints per trigger cold. Report uncertainty across independent starts, not across repeated continuations.
- The primary outcome is the signed BP difference per start, counting zero where the rule does not apply. Both per-trigger means and panel sign agreement are diagnostics. A positive root-level lower confidence limit is necessary to advance, but not enough for deployment without a full-game test.

Reproduce with `bash run_midgame_choice25_three.sh`.

## Held-out outcome

- 28/2,048 triggers (1.37%), with 20 positive and eight negative estimated differences. 16 were positive in both 32-pair panels.
- +0.001353 BP per start, approximate 95% interval +0.000212 to +0.002495. At triggers, +0.09899 BP, interval +0.02252 to +0.17545.
- Individual differences range from −0.36845 to +0.35720 BP, so this is not reliable advice for every triggered board. The endgame values are exact; the midgame estimate is not.
- All 3,584 seven-turn endpoints solved; all 112 independent cold rechecks matched. All triggered baseline actions match the actual V1 entry point. Three existing scoring/transition checks passed.

This clears the screening criterion but is not a production recommendation. Next: test the frozen rule in complete, independently seeded games, eligible at any V1 stop from 18 to 15 turns left, with a common tail. Quantify frequency, whole-policy lift, and individual downside. No live changes.
