# Does the broader scoring policy transfer to 8–11 turns left?

The validated expanded scoring policy only acts with 12–28 turns left.
Test its frozen midgame calibration at 10–11 and 8–9 turns left, separately
and together. The original 12–28 window is untouched. Both methods let v1
choose when to stop, which dice to reroll, and where to enter zeros. Keep a
fixed exact seven-turn solver in every test arm; this is a transfer test,
not an expansion of the exact endgame. 4,096 disjoint seeded games with
shared dice and the same exact tail. The comparison of interest is the
increment over expanded scoring, not just against unmodified v1.

There is also a separate exact diagnostic at the eight-turn boundary. Once
a player elects to score rather than roll again, seven turns remain. For 32
fresh positions where the new heuristic changes the positive score, take
every legal score category (including zeros) into that exact tail. Compare
each method to the provably best **score action at that stop**. It is not a
proof of the best action when rerolling is still legal, or an estimate of
how often the heuristic triggers in every game. Differences are exact
conditional on each selected board, while distribution estimates remain
subject to sample uncertainty.

```sh
# Compile the integer boundary solver as in local-score-aware-hold.md.
node local-score-bridge.mjs /tmp/oracle-exact
node local-score-bridge-eight-audit.mjs /tmp/oracle-exact
```

## Exactly valued score categories with eight turns left

32 fresh changed roots found in 587 game prefixes. At these selected stops,
the candidate beat v1 on 26 and lost on six. The average exact difference on
those roots was +0.1480 BP per changed score choice (approximate root-sample
95% interval +0.0790 to +0.2171). The candidate matched the best legal score
on 25/32 vs v1 on 4/32. The mean gap to the best available score was 0.0271 BP
for the candidate and 0.1751 for v1. The largest observed loss vs v1 was
0.331 BP, so a good heuristic must still defer to the exact score evaluator
when it can finish. This audit used 144 exact endpoints and two cold checks.

## Whole-game results

| Window added | Incremental BP/game vs expanded scoring (approx. 95%) | Changed games | Switches |
|---|---:|---:|---:|
| 10–11 turns left | +0.00805 [+0.00093, +0.01517] | 491 | 521 |
| 8–9 turns left | +0.00915 [+0.00564, +0.01265] | 441 | 463 |
| Both | +0.01568 [+0.00768, +0.02367] | 848 | 965 |

With the two windows the full candidate measured +0.20897 BP/game over v1,
vs +0.19329 for expanded scoring alone in the same games. This is a small
additional result in one fresh batch, not a warrant to tune on its outcomes
or claim improvement to other facets. Largest sampled combined loss:
−2.903 BP on a turn-11 Fives 5 → Choice 22 switch (seed 923605045). The
matched path is not a causal estimate for that scorecard. 8,116 shared
boundary evaluations plus 32 exact cold checks. No change to live or draft.
