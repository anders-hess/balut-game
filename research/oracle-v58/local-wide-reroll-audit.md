# Last-roll reroutes when v1 plans to reroll three or more dice

Earlier screens focused on stopping or rerolling at most two dice. This pass
looks at the first qualifying last-roll choice in each independent v1-path
game where v1 rerolls three dice or four/five dice. The four strata combine
those two sizes with opening (22–28 turns left) and midgame (12–21).
The first six eligible positions per stratum have a more conservative option
within 0.40 v1 Big Points. The sample is enriched, not a population incidence
estimate. No extra look at positions based on their rollout results.

Shortlist at most one v1-ranked action in each direction (fewer dice, same
number with different holds, more dice), and the unchanged v1 hold. Stopping
uses the frozen expanded scoring policy, just as a reroll's eventual score
does. Integer outcome weights sum to 7776 for every arm: the within-turn
chance distribution is exact and equivalent end-of-turn scorecard actions are
coalesced. Continuations use common random numbers with the same frozen
scoring policy and exact final seven turns. Solving the last seven exactly
neither makes the continuation estimate exact nor makes the shortlist
exhaustive. Two exact boundary values per root are verified by a separate
cold solve.

The first 16 suffix paths select one candidate versus v1; the next 16 can
admit only that candidate (nomination mean ≥0.06 and confirmation normal
lower bound >0.02 Big Points; a screening rule, not mathematical proof).
The final 64 paths never pick or admit anything. Report uncertainty of the
difference across roots as well as downsides, in Big Points per tested
position, not per game. No live policy changes.

Run with the same exact batch binary as `local-score-bridge.mjs` uses:
`node research/oracle-v58/local-wide-reroll-audit.mjs /path/to/exact-batch`.
Run `node research/oracle-v58/local-wide-reroll-audit-checks.mjs` on the saved
output.

## Held-out result

24 new roots, 72 paired alternatives, 846 distinct within-root scoring
branches, 79,438 boundary boards, and 48 separate cold checks. Root seeds
start at 925301000; the disjoint suffix pool starts at 925401000.

| Phase | Admitted switches | Negative switches | Mean per position | Approx. 95% |
|---|---:|---:|---:|---:|
| Opening | 1/12 | 0 | +0.00959 | [−0.00921, +0.02839] |
| Midgame | 0/12 | 0 | 0 (unchanged) | — |
| Combined | 1/24 | 0 | +0.00479 | [−0.00460, +0.01419] |

The opening switch at seed 925301033, 24 turns left, dice 1–1–3–4–6,
keeps the 6 instead of v1's lone 4. In the 64 held-out paired suffix
paths it gained +0.1151 Big Points, with a nominal per-position interval
[+0.0025, +0.2277]; individual paired paths ranged from −0.901 to +1.211.
That interval is not family-wise adjusted. This is a lead for a matched
board-family teacher test, not a transferable rule.

The naive selector switched 5/24, with one negative point estimate and
a worst result of −0.0304 [−0.1517, +0.0908]. Its mean per root was
+0.00841 [−0.00280, +0.01963]. Neither method demonstrated reliable
panel-wide gain. These enriched-position frequencies cannot be projected
onto games. No full-game comparison was warranted for this position-specific
screen and no model was promoted. Next, vary scorecard pressure on Fours and
Sixes to test when protecting a high die actually generalizes.
