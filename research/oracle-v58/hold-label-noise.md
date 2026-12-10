# Last-reroll hold label noise

Base: `0b656a204b84f47147b558918091531e8063b692`. This pilot diagnoses the
supervision used by the rejected hold model. It selects holds separately for
each observed root; it neither fits a policy nor estimates whole-game gains.

## Design

Take the first eligible v1 last reroll in the 15–18 turns-left window on each
of 24 consecutive root seeds starting at 3820000000. Eligibility is checked
before the continuation draws. For root offset i reserve 32 seeds starting at
3821000000 + 32i. Use the first 4 for label panel A, the next 4 for an
independent replicate B, and the next 8 for held-out evaluation H. For the
single-continuation comparator take the first draw of A and of B. The root,
legal holds, scoring decisions, evaluation panel and target are identical.

For every legal hold, sum every final-roll multiset with integer weights on
a common denominator of 7776. Apply v1's final scoring rule. From every
distinct resulting scorecard replay v1 with the same continuation dice,
then solve each four-turn endpoint with exact integer arithmetic. Subtract
the v1 hold before converting to floating point. The data archive contains
the full root, legal holds, v1 index, seeds and per-continuation paired BP
differences. An empty hold string means reroll all five dice.

For each label budget, select the maximum mean label independently in A and B
(ties prefer v1 if tied for best, then enumeration order). Report how often
the two choices agree. Evaluate both choices against all eight H draws,
averaging the two results within each root. Empirical regret is the best
mean on H minus this evaluated value. Selecting the reference maximum on H
can inflate absolute regret. The identical reference cancels in the paired
regret reduction. Nominal 95% intervals use the standard error across roots;
replicate choices and individual holds are dependent within a root.

For a later-state control, try eight other root seeds (offsets 100–107) at
five turns remaining. Each scored successor is already on the four-turn
boundary, so all hold gaps are exact conditional on the fixed v1 scoring
rule and optimal four-turn tail (stored as rounded floating-point BP).
This removes continuation uncertainty but changes the positions sampled.

## Reproduce

From this directory with Node.js 24 and GNU g++ 14:

```bash
bash run_hold_label_noise.sh > /tmp/hold-label-noise.json
gzip -dc hold-label-noise.json.gz | cmp - /tmp/hold-label-noise.json
node hold-label-noise-audit.mjs > /tmp/hold-label-noise-summary.json
cmp /tmp/hold-label-noise-summary.json hold-label-noise-summary.json
```

## Findings

All 24 midgame roots qualified. Replicate top choices agreed on 4/24 roots
with one continuation and 6/24 with four. The change was +8.3 percentage
points (nominal 95% interval -11.8 to +28.5). On H, mean empirical regret
fell from 0.1694 to 0.1432 BP per root, a paired reduction of 0.0262
(-0.0334 to +0.0858). Mean gain over v1 was -0.0959 (-0.1739 to -0.0179)
and -0.0697 (-0.1426 to +0.0032), respectively. Low agreement establishes
instability of the selected hold; near-ties can change its identity cheaply.
Four continuations did not establish better decisions than v1 or a reliable
regret reduction. This benchmark does not attribute the earlier whole-policy
loss to label noise alone.

Six of eight later root seeds qualified. The exact best hold beat the v1
hold on one of six, by 0.00527 BP, with a mean available gain of 0.00088 BP.
These are noise-free labels for this constrained target; the small observed
action gaps and different phase limit their value as substitutes for midgame
supervision.

Next: on fresh midgame roots, test a predeclared conservative switch rule
that keeps v1 unless independent continuation panels agree on the challenger;
evaluate all roots on a third untouched panel.
