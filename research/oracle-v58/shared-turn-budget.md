# Four future slots competing for four turns

Test exactly one category decision at v1's actual stopping roll with five
turns left. A root qualifies when v1 scores positively and at least one
other open category also scores positively. Rank only the positive choices;
keep v1 on all other roots and on ties with v1. The main denominator is all
sampled roots, with a separate eligible-only breakdown. Freeze 128 development
roots starting at 3870000000 and 512 holdout roots starting at 3871000000.
No fitting. For advancement require positive paired gains against both v1
and the independent-capacity control on holdout, with both nominal 95%
lower bounds above zero. These two comparisons form a conjunctive gate.

The linear afterstate model in afterstate-score-model.mjs uses category
slots, totals and threshold features. The earlier evaluateFeasibleSchedule
in action-bellman.mjs already has a feasible fixed schedule after an
adaptive prefix. The new comparison isolates competition for the *same
realized opportunities* by relaxing just the across-category assignment
constraint. It does not claim that scheduling itself is new.

Build 64 fixed four-turn scenarios using separate seeds 3872000000–3872000063.
In each turn, generate three complete five-dice rolls. Each category's
offer is its highest score on the three rolls. Every aftercard sees the
same offers. The shared model enumerates all 24 assignments of the four
turns to the remaining four slots and takes the largest terminal BP total,
including category rewards and total-small bonus. The independent control
fills each category's k slots with its own k best distinct turns, allowing
different categories to reuse a turn. Componentwise monotonicity makes this
optimal for the relaxed objective. Both selectors maximize summed scenario
BP. A synthetic collision fixture verifies the shared restriction costs
exactly 2 BP when two thresholds compete for one roll.

These are clairvoyant approximations: even the category offer can look at
later full rolls, and neither model reproduces adaptive legal dice holds.
They provide no established bound on the real game. When a proven optimum
is available it takes priority. Here both selectors are evaluated offline
as hypothetical choices before reading exact labels. Solve *every* legal
scoring successor optimally for four turns. Regret is the exact best legal
value (including scratches) minus the selected value. Gains are paired
within root. Uncertainty across roots is conditional on the frozen scenario
bank. The experiment does not estimate repeated use or earlier-phase value.

From this directory run `bash run_shared_turn_budget.sh > /tmp/budget.json`
and compare with `cmp /tmp/budget.json shared-turn-budget-results.json`.

## Results

On development, shared minus v1 was +0.02438 BP per root, independent minus
v1 +0.02682, and shared minus independent -0.00244. On holdout, 188 of 512
roots qualified (36.7%). Mean exact regrets across all 512 were 0.06903 for
v1, 0.05210 shared and 0.05254 independent. Shared switched 42 times with
35 gains and 7 losses; independent switched 45 times with 37 gains and
8 losses. Both had a worst switch of -0.73543 BP and best of +1.04072.

Shared minus v1 was +0.01692 BP [0.00784, 0.02601], independent minus v1
+0.01649 [0.00727, 0.02571], and shared minus independent +0.00044
[-0.00118, 0.00205]. On eligible roots only, respective regrets for v1,
shared and independent were 0.06033, 0.01424 and 0.01543 BP. Against the
best positive choice the available gain averaged 0.02161 BP across all
roots. Both proxies capture much of this restricted opportunity. Evidence
for added value of the shared assignment is inconclusive, so the candidate
does not advance to a full-game benchmark. No rollout policy was changed.
