# Does Fours/Sixes quota pressure improve the choice of a single held die?

The wide-reroll audit found one opening board where holding a lone six
instead of v1's four was +0.115 estimated Big Points on fresh suffixes.
This test uses new scorecards and freezes a mechanism instead of copying
that choice: prefer a switch only when its isolated, post-roll Fours and
Sixes quota advantage beats its v1 disadvantage by more than +0.03 BP.

The opening (22–28 turns left) and midgame (12–21) each have four fresh
natural replay roots per v1 hold face. Both number categories still have
a slot, the roll includes 4 and 6, exactly one roll remains, and v1
values the other hold no more than 0.20 BP below its choice. A seed's
first matching position is used or rejected by the gap condition, with
no selection based on estimated outcomes. These are enriched roots
rather than a population-wide sample.

The quota model uses the exact probability of reaching 13 matching dice
in each isolated row, given its existing score and open slots, assigning
one future turn to each slot and maximizing matching dice on that turn
(up to three rolls). The model ignores competition for turns and treats
the rows separately. It is not a bound for the full optimization problem.
Within-turn four-dice outcome weights are exact and the end-of-turn
score comes from the same frozen expanded implementation in both arms.
All suffix paths are paired, using a common exact final seven turns.
Equivalent terminal boards are coalesced by the exact solver's serialized
boundary state, and two per root are verified by a separate cold solve.

For comparison only, a position-specific teacher uses the first 16
suffixes to nominate a switch and the next 16 to test admission (nomination
mean ≥0.06 and confirmation normal lower bound >0.02). The independent
48-suffix holdout evaluates the teacher, the fixed quota rule, and the
non-confirming selector. None of those holdouts admits a policy or proves
global optimality. Report per tested position, not per game.

Run `node research/oracle-v58/local-four-six-pressure.mjs /path/to/exact-batch`
with the same binary as the wide-reroll audit; validate saved output with
`node research/oracle-v58/local-four-six-pressure-checks.mjs`.

## Held-out result

16 new roots, 520 grouped within-turn branches, 39,474 distinct exact
boundary boards and 32 separate cold checks. Root/suffix pools start at
925501000 / 925601000 respectively.

- Frozen quota rule: no switches in 8 opening positions; 1 in 8 midgame
  positions, with −0.0559 BP on that switch (nominal interval
  [−0.1711,+0.0593]). Panel mean −0.00349 per tested position
  [−0.01034,+0.00335]. The observed loss on the sole switch was not precise,
  but this rule did not show a gain.
- Position-specific teacher: zero opening admissions and one midgame.
  With 17 turns left on seed 925501294, keeping the six over v1's four
  measured +0.1242 BP [+0.0113,+0.2370] on 48 new paths, nominal for that
  board only. Overall +0.00776 [−0.00745,+0.02297] per tested position.
- Naive selector: 8/16 switches, 3 negative means, −0.0559 worst mean;
  mean +0.01468 [−0.00644,+0.03580] over the enriched panel.
- Always keeping the six over the four: +0.0192 [−0.0204,+0.0588] on
  these balanced v1-face roots. No support for a universal higher-die rule.

No rule was promoted or tested at whole-game scale after this screen.
Two distinct favorable position estimates (one from the previous audit)
now show why a blanket retention rule is a poor substitute for modeling
scorecard context: even the explicit quota rule missed both examples.
Investigate downstream scoring competition (Choice/bonus/distribution of
eventual field assignments) rather than expanding the same isolated
quota heuristic.
