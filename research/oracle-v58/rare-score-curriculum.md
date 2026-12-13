# Train on rare category choices without assuming v1 is wrong

The preceding [category-slot pilot](slot-competition.md) sometimes turned a
legal five-of-a-kind into Fours instead of taking Balut. That finding suggests
asking different training questions, not hardcoding “always take Balut.” This
pilot trains two separate scoring models on matched counterfactual examples
where a player can use a Balut or Full House now, or save the slot by taking
another positive score on the same dice.

## Frozen design

- After v1 chooses to score, include a position only if Balut or Full House
  is currently legal, positive and open, and has a positive alternative.
  If v1 has chosen another positive category, the rare category is the
  only candidate. If v1 has chosen the rare category, consider every
  other open positive category. Reroll, timing, zeroes and other choices
  are unchanged. Opening is 22–24 turns left, middle 15–18.
- Generate v1 trajectories with natural dice. Keep the first qualifying
  unsaturated cell per seed. Collect 20 distinct seeds per phase and rare
  category, so Full House does not crowd out Balut. Do not select by reward.
  This changes both the composition and the number of roots vs the older
  unstratified model. It does not impose coverage of the v1-choice direction.
- Force each action on identical dice. Use eight independent paired future
  streams per root with frozen v1 through the seven-turn boundary. The last
  seven turns use an exact expected Big Points solver, and every comparison
  uses the same continuation. This removes tail sampling noise but the
  earlier rollout estimate is not a proof of the correct move.
- Fit the same scorecard features, root-weighted ridge and threshold as the
  preceding plain model. Model coefficients value the scorecard left after
  using a slot, not just immediate Small Points. Keep v1 for predicted gain
  less than +0.10 Big Points; ties stay with v1. Compare both models using
  the **same rare-choice gate**, against unchanged v1 for earlier decisions.
- Test on 1,536 disjoint full games sampled at natural frequency. Use the
  same innovations in every arm, and do not condition the game-level result
  on a trigger. Hold the exact final seven turns fixed in all arms. Report
  separate opening and middle policy effects and the incremental difference
  vs the old fit. These are paired means of integrated final Big Points,
  not realized win counts. Neither implementation changes the application.

Run from the repo root:

```bash
ORACLE_MODEL_OUT=/tmp/rare-model.json \
  bash research/oracle-v58/run_rare_score_curriculum.sh > /tmp/rare-results.json
```

Unit checks cover the two directions of the fork, legal score and open-slot
requirements, and retention of v1 on zero predicted gain. Training replays
the first alternative batch in each shard cold and checks the exact
numerators. Any unresolved endpoint fails the run rather than becoming an
estimated value. The report retains disjoint seed definitions and exact
signed sums in eight consecutive blocks for comparison.

## Results: less harmful than the earlier fit in the opening, still not v2

The frozen curriculum covered 80 roots, 151 candidate-versus-v1 contrasts
and 1,848 exact continuation endpoints. V1 already chose the rare category
on 79 of the 80 roots. The design achieved category coverage, but not a
balanced view of directions. The independent game test had 523 solved
boundary evaluations across divergent games; 844/1,536 games had an
eligible v1 stop in the opening and 955/1,536 in the middle.

| Window | Curriculum vs v1 (BP/game, nominal paired 95%) | Changed | Better / worse / tied | Curriculum minus prior fit |
|---|---:|---:|---:|---:|
| Opening | −0.00893 [−0.01793, +0.00008] | 22 | 8 / 14 / 1,514 | +0.09886 [+0.06040,+0.13731] |
| Middle | −0.02419 [−0.03795, −0.01043] | 73 | 22 / 49 / 1,465 | −0.00790 [−0.02532,+0.00953] |

The old model under the same gate lost −0.10778 opening and −0.01629
middle BP/game against v1. The new opening model eliminated most of its
loss by switching less often (22 instead of 148 games), not by finding an
improvement over v1. In the middle, it switched more often and lost
against v1. Both worst curriculum cases involved Full House and had
different directions: away from it into Fours 8 in the opening (−2.94 BP),
and into Full House 18 from Fours 12 in the middle (−5.11 BP). These are
trajectory outcomes, not conditional action values.

Reject the policy for deployment. Increasing coverage of rare dice alone
did not solve the valuation problem. If working on this decision family
again, separate the directions explicitly, especially when an early
Full House bonus is still attainable versus already lost. Aim for a policy
that knows when the current hybrid training target is inconclusive, and
test against v1 on new games. Another useful independent direction is the
opening/midgame stop decision with exact within-turn probabilities and a
locally learned continuation value.
