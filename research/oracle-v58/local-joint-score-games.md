# Choice and flexible number rows on the same fresh games

Evaluate two frozen scoring candidates jointly. The Choice model may switch a
positive number-row score into Choice; the flexible number model may switch
among positive Fours, Fives and Sixes scores. At a V1 stop, if both nominate,
prefer the already replicated Choice candidate. This is a fixed precedence
rule, not an assertion that the scores of the two models are comparable.
There are no direct changes to reroll, stop or scratch decisions.

Run one V1 reference and nine counterfactual policies (Choice only, number
only, both, in each of opening-only, midgame-only and both windows). Each
prefix uses identical innovations by turn and roll. The final seven turns
use the same exact solver for all policies; equal boundary states cancel
and unequal ones are evaluated as exact integer expectations. This measures
the gain from earlier scoring choices above an unchanged exact tail.
The 4,096 seeds (921401000–921405095) are disjoint from the candidates'
prior training and evaluation. Intervals are nominal paired 95% normal
intervals, not multiple-comparison-adjusted. Effects are Big Points per game.

```sh
bash research/oracle-v58/run_local_joint_score_games.sh > /tmp/joint-score.json
```

| Window | Choice vs V1 | Numbers vs V1 | Joint vs V1 |
|---|---:|---:|---:|
| opening | +0.05685 [+0.03855, +0.07516] | +0.01773 [+0.00702, +0.02844] | +0.07322 [+0.05221, +0.09424] |
| midgame | +0.05910 [+0.04092, +0.07727] | +0.02131 [+0.00803, +0.03458] | +0.07420 [+0.05338, +0.09501] |
| combined | +0.10689 [+0.08171, +0.13208] | +0.03806 [+0.02103, +0.05508] | +0.13522 [+0.10648, +0.16395] |

| Window | Joint minus Choice | Joint minus numbers | Interaction |
|---|---:|---:|---:|
| opening | +0.01637 [+0.00581, +0.02693] | +0.05549 [+0.03700, +0.07399] | -0.00136 [-0.00566, +0.00294] |
| midgame | +0.01510 [+0.00369, +0.02651] | +0.05289 [+0.03557, +0.07020] | -0.00621 [-0.01533, +0.00292] |
| combined | +0.02832 [+0.01303, +0.04362] | +0.09716 [+0.07225, +0.12207] | -0.00973 [-0.02135, +0.00189] |

Joint across both windows changed 2210 choices in 1799
games, with 74 positions where the candidates both nominated.
Across all pairs, 1226 improved, 554 declined and 2316
tied. The most negative sampled prefix was seed 921403716
(-5.781 BP; [[22, 'score:sixes:24', 'score:choice:29'], [18, 'score:sixes:12', 'score:choice:23']]). This is a sampled prefix plus
an exact conditional tail, not a local regret estimate. The batch evaluated
4172 worker-unique boundary states and used no tail fallback.

Both marginal contributions remain positive on the same seeds in each
tested window. Keep the joint rule as a research candidate. The combined
effect must be measured, not obtained by summing the standalone effects;
the observed interaction is negative, but its interval includes zero.
Next, audit individual large losses with fresh suffixes and test whether a
common ranking can improve head-to-head conflicts without weakening the
uncontested choices. Neither the live app nor draft PR #3 is changed.
