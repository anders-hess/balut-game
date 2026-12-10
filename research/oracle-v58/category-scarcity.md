# Protecting the first scratch in a scarce category

Base d2261fa0729a6ae28706ce1a3e0763d7e0c2784f. Development seeds
3860000000–3860000255; untouched holdout 3861000000–3861002047. No fitting,
label calibration or reuse of five-turn audit positions. Freeze the model
and always-switch control before running either split. The experiment covers
two isolated windows (22–24 or 15–18 turns left) and two disjoint triggers:
exactly one or exactly two open Straight/Full House slots, every filled slot
positive, v1 stops and would score zero there, more Choice slots open than
in the protected category. Thus the two-slot analogue requires at least three
open Choice slots. A union of the two strata has their combined incidence.

## Estimated value model

Protect the category if its completion bonus times its estimated probability
of completion exceeds the cost of consuming Choice now. A fair fresh roll
hits Straight on 240/7776 ordered outcomes and Full House on 300/7776. For k
open slots and n remaining future turns approximate completion by
P[Binomial(n,p) >= k]. This uses natural first-roll hits only, assigns every
such hit to the category, and ignores competition, rerolls and forced
future scratches. These simplifications can bias the forecast in either
direction.

Approximate each future dedicated Choice score as the sum of five independent
dice kept on 5 or 6 after rolls one and two. The final face probabilities
are 4/54 for each of 1–4 and 19/54 for each of 5–6. This yields mean 23.056.
Convolution gives the chance of reaching 100 in Choice under this policy,
with and without spending the observed roll now. Cost is twice the loss in
threshold probability plus (23.056 - observed sum)/50, a local linear proxy
for the total-small bonus. Both are modeling assumptions; the bonus proxy
ignores individual breakpoints and saturation. Exact roll probabilities
do not establish an exact game value.

Proven optimal legal decisions for expected final BP take precedence. The
model runs only at the two specified approximate v1 scoring windows. Holds
and stop choices come from v1 on the current trajectory. Every paired game
uses the same indexed rolls and the exact optimal solver from four turns
left. No model decisions occur in that tail. A game without a switch shares
v1's endpoint exactly; simulations branch only when a first switch is
possible. The control uses the same trigger and always chooses Choice.

Four model contrasts (two windows by two slot counts) use conservative
Bonferroni-adjusted two-sided normal intervals (critical value 2.498).
Require a positive adjusted lower bound in at least one window of the
same trigger and no reliably negative result in the other. A zero-variance
sample with no activations provides no efficacy interval. Controls are
descriptive. Funnel counts are diagnostics; board opportunities count
category/decision pairs, first scratches count v1 decisions by open slots.

## Reproduce

From this directory run `bash run_category_scarcity.sh > /tmp/scarcity.json`
then `cmp /tmp/scarcity.json category-scarcity-results.json`. The runner
includes synthetic activation, abstention, valid positive score, prior
scratch and Choice-capacity checks.

## Incidence and decision

All four holdout trigger/window cells had zero games triggered out of 2048,
as did the development split (0/256). The model and always-switch control
therefore had identical trajectories to v1: zero switches, wins or losses,
zero sample mean and zero worst observed paired loss. No positive adjusted
lower bound was established. Do not adopt. Efficacy conditional on triggering
is unmeasured. Under independent streams, the exact one-sided 95% upper
bound on the per-game chance of *any* of the tested triggers is
1 - 0.05^(1/2048) = 0.1462%. This is an incidence bound, not a BP interval.

| Holdout funnel | Opening | Midgame |
|---|---:|---:|
| v1 scoring decisions | 6144 | 8192 |
| Board opportunities, one / two open | 411 / 2059 | 3571 / 3623 |
| Straight or Full House scratches (any board) | 0 | 97 |
| First scratches with 1 / 2 / 3 / 4 open (any Choice capacity) | 0 / 0 / 0 / 0 | 0 / 0 / 3 / 73 |

Thus the window and board requirements are feasible. In these streams v1
scratched elsewhere or chose a positive score when the target pattern
would have needed its first zero. The other 21 midgame scratches followed
an earlier zero. Rarity is empirical; the study proves no impossibility.
A future experiment could measure incidence later in the game on fresh
seeds before spending a holdout on this intervention.
