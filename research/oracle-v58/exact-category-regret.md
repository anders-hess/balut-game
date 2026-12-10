# Exact category opportunity at v1's stopping point with five turns left

Seeds 3850000000–3850000255 were fixed before measurement, with halves
of 128. Each supplies one board and the dice at the point where v1 scores
on turn 24 of 28. All 256 qualify, including early stops. Keep v1's stopping
and hold choices, then evaluate every legal category and all four remaining
turns optimally. Strict differences use exact integer numerators over
7776^12; nominal intervals are across independent seed draws and are not
uncertainty about the solution for an individual board.

| Scoring opportunity | Count | Sum of expected BP gain |
| --- | ---: | ---: |
| Scratch to positive | 38 | 15.036 |
| Positive to positive | 18 | 4.970 |
| Scratch to scratch | 16 | 1.794 |
| Positive to scratch | 4 | 0.202 |
| v1 tied for best | 180 | 0 |

Mean +0.08595 BP per sampled decision (nominal 95% +0.05498 to +0.11692);
first half +0.07811, second +0.09378. Relative to the full opportunity
of 22.002 aggregate BP, 85% came from preserving the last available slot
in the category selected by v1 while spending a slot in a category with
more than one open. This describes maximizing actions, not a causal
decomposition. No winning move immediately crossed a sum-category
threshold. In both halves there were large contributions from switches to
Choice, including preserving a still-live Straight category rather than
writing its first zero. No candidate policy was adopted.

Examples, reproducible from the archived exact numerators: seed
3850000189 rolled 12346, with one Straight slot and all four Choice slots
open; v1 took a zero in Straight, whereas taking 16 in Choice gained
2.36301 final expected BP with optimal continuation. Seed 3850000088
rolled 22345 with the same open slots and took the same v1 scratch;
Choice for 16 gained 2.32577. Both preserve the chance of completing the
four-positive Straight requirement and the two examples show the pattern
on different seed halves. These large cases are not representative of
typical changes. There is no evidence here of a gain earlier in the game
or from repeated overrides in a full game.

## Next policy to falsify

Test a contingency-aware scorecard value separate from the existing
independent-category heuristics: when v1 proposes the first scratch in the
last slot of a still-perfect Straight or Full House, and positive Choice is
available with multiple open slots, compare v1 and Choice by the marginal
probability of completing the protected category, net of lost expected
Choice/bonus points. Fit/calibrate on newly generated exact positions, not
the audit cohort. Freeze the resulting rule, then test on fresh paired
games with earlier triggers isolated (22–24 and 15–18 turns remaining),
unchanged holds/stops and a shared exact tail. Reject adoption if neither
window has multiplicity-adjusted lower 95% paired BP bound above zero or
if either window shows a reliable loss. Report trigger counts and loss
tails separately, including rare or absent triggers. A late-game
mechanism is a hypothesis, not a reason to assume earlier transfer.

## Reproduction

Run `bash run_exact_category_regret.sh` from this directory (Node 24,
GNU g++ 14); stdout contains exact values for every candidate. The runner
compares its first sampled prefix to the deployed v1 entry point and
checks shared versus cold exact continuation on each legal successor at
that position. Both continuation checks share the integer solver.
`exact-category-regret-summary.json` retains both-half breakdowns and
the two example scorecards with exact action values.
