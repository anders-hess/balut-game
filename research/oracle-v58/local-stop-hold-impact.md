# Expected Big Point impact: score now or use the last roll

Extend the scoring-option panel to contested decisions with one roll remaining.
Start at the v1 decision and only keep scorecards where the shortlist includes
both scoring now and a legal hold to reroll one or two dice. Consider v1 plus
the strongest challenger in each eligible action size by original BPIV
within 0.22 BP of v1. This is not an exhaustive action search. If the player
chooses to score now, use the expanded scoring recommendation; after a
reroll use the same policy on the resulting dice. The two arms have the same
expanded scoring and v1 holding/stopping continuation thereafter.

Enumerate the exact 6 or 36 equally likely last-roll outcomes; for each legal
hold, merge outcomes that reach the same scorecard. A stop has one outcome
with weight 36. Apply matched future streams to all scorecards, with the same
exact final seven turns. Produce a paired Big Point gap against the frozen
reference action for each option. Use 32 future paths for the display panel,
then another 64 independent paths for checking. An interval crossing zero
does not establish which choice is better. These are estimates conditional on
the policy, not proofs of optimal early or middle play.

The 24 sampled scorecards are stratified equally by phase and by whether
v1 stops or rerolls. They deliberately contain close contests, so coverage
here is not a frequency estimate for all games. Stop-versus-hold comparisons
are reported separately from hold-versus-hold possibilities. No candidate
policy change, no live interface change.

```sh
# Compile the integer boundary solver as in local-score-aware-hold.md.
node local-stop-hold-impact.mjs /tmp/oracle-exact > local-stop-hold-impact-results.json
node local-last-roll-teacher-check.mjs local-stop-hold-impact-results.json
```

## Results: useful when the gap is clear, insufficient as a general replacement

| Phase and comparison | Comparisons | Directional in 32 paths | Same sign on fresh estimate | Fresh interval also excludes 0 | Gap error vs fresh panel: v1 proxy → paired |
|---|---:|---:|---:|---:|---:|
| Opening: stop / hold | 13 | 4 | 4 | 3 | 0.164 → 0.231 BP RMSE |
| Middle: stop / hold | 15 | 2 | 2 | 2 | 0.101 → 0.109 |
| Opening: hold / hold | 10 | 5 | 5 | 5 | 0.038 → 0.066 |
| Middle: hold / hold | 10 | 6 | 6 | 5 | 0.049 → 0.042 |

All 17 tagged gaps kept their direction in the independent check, but 31 of
48 comparisons were unresolved in the display panel. There was no clearly
better alternative to v1 in the 32-path panel. The paired numbers were
less accurate than v1's proxy in three of four cells against the noisy
independent reference. The score-choice result cannot be generalized to
stopping and holds. For example, with 21 turns left and 1-2-4-5-6,
taking Fours 4 instead of keeping 2-4-5-6 cost an estimated 0.31 BP in
the first panel and 0.23 in the fresh check [0.11, 0.36].
That supports showing a conditional gap for that board, not a generic rule.

22,401 distinct boundary evaluations within roots plus 48 independent cold
checks. The verifier reproduced both panels' action-level differences from
the terminal weights. The live game and the draft are unchanged.
