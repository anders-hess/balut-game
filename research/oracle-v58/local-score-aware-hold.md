# Does better scoring also improve the last hold?

Research only. The previous joint experiment held v1's stopping/reroll policy
fixed and improved some positive scoring choices. This asks whether anticipating
those scoring overrides can improve **the preceding decision**, when one roll
remains. Both arms still use the same frozen Choice-first joint scoring policy;
the live v1 and the draft are unchanged.

For each eligible position, let the old terminal value be v1's best SCORE_NOW
BPIV. Add 0.25 BP to a terminal roll if the frozen joint rule overrides v1 there.
The 0.25 credit is a fixed search proxy, not a calibrated causal estimate; it is
not the developer's claim of a true value for every override. Rank scoring now
and all legal holds that reroll one or two dice by the probability-weighted
terminal proxy. Include a position only if v1 scores or rerolls at most two
dice. Require a proxy advantage of 0.02 BP before switching. Exact multiset
probabilities are used for that last roll, not simulations. No first-roll change.

Local test: the first nomination each fresh game contributes one root until 12
per phase. For each nominated root, enumerate 1/6/36 immediate branches in each
arm. Evaluate them with 24 fresh matched future streams per root. The final
seven turns' conditional expected values are exact in both arms. Confidence
intervals across positions use roots, not all branches or suffix streams.
These are conditional effects, not effects per game.

Whole-game test: 1,024 entirely different seeds; unmodified v1, joint scoring,
and joint scoring with the new decision enabled in the opening, middle, or
both. All five arms receive the same exact seven-turn solver. The primary
incremental comparison is against joint scoring; comparing only against v1
would attribute the existing score-row gain to the new hold rule. We report
approximate paired intervals. The late exact component is not a new improvement.

Tests assert the v1 backup matches its original BPIV at audited roots, proxy
switches strictly increase exposure to an override, untouched games replay to
the same boundary under joint scoring, exact denominators agree and cold
recomputations agree with shared boundary values. The seeds for locating roots,
estimating their effect and evaluating entire games are disjoint.

```sh
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_BEFORE_ROLL -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE \
  exact-boundary-batch.cpp -o /tmp/oracle-exact
node local-score-aware-hold.mjs /tmp/oracle-exact
node local-score-aware-hold-games.mjs /tmp/oracle-exact
```

## Results (held out; no adoption)

| Window | Nominated roots: change in expected Big Points per decision (approx. 95%) | Whole games: change vs joint scoring (approx. 95%) | Games with changed action |
| --- | ---: | ---: | ---: |
| Opening | +0.0300 [−0.0287, +0.0888] (9/12 positive) | +0.00599 [−0.00100, +0.01298] | 12 / 1,024 |
| Middle | −0.0129 [−0.0897, +0.0639] (5/12 positive) | −0.00297 [−0.01831, +0.01237] | 50 / 1,024 |
| Both | Not pooled | +0.00302 [−0.01384, +0.01988] | 61 / 1,024 |

The root collection saw 1,841 eligible opening decisions and 712 middle
decisions before reaching 12 nominations in each; counts stop at the first
nomination per game. The independent whole-game frequencies are more directly
interpretable. Across local and whole-game tests, 5,937 and 1,537 boundary
scorecards respectively were evaluated, plus 48 and 16 cold checks. Joint
scoring on its own beat unmodified v1 by +0.08576 [+0.02507, +0.14646] in
this same test; enabling the last-roll rule in both windows gave +0.08878
[+0.02627, +0.15129] vs v1. The incremental +0.00302 is not established.

The worst local opening case was 4-5-5-5-6 with 22 turns remaining:
stopping rather than rolling lost an estimated 0.239 BP (uncertain).
In the middle, the worst local case rerolled from 1-1-6-6-6 instead of
locking a full house, estimated −0.231 BP (uncertain). The largest matched
whole-game loss, −4.253 BP at seed 922101626, was from a midgame one-to-two
dice switch. That one trajectory is not a causal estimate for the position.

**Keep the last-roll policy unchanged.** More opportunities for a scoring
override are not a reliable stand-in for the value of the resulting scorecard.
A next method should learn paired scorecard value differences with actual
BP labels and propagate them through the last-roll tree, using disjoint
training/calibration/evaluation and accounting for uncertainty. Do not select
an opening-only rule based on these 12 changed games.
