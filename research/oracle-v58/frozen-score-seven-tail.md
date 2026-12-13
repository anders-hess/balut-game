# Does the frozen opening scorer still help with an exact seven-turn tail?

This is a new-seed transfer test of an existing candidate, not a new fit.
The [four-turn audit](afterstate-score-decision-types.md) measured +0.04636
expected final Big Points (nominal 95% +0.02155 to +0.07116) for changing a
positive scoring category to another positive category with 22–24 turns
left. Its same midgame contrast did not establish a gain. The question here
is whether that opening result survives a stronger common continuation
on independent roll streams, after newer models failed to improve on v1.

- Freeze `pickScoring`, its trained coefficients and its +0.10 predicted-BP
  minimum. Accept its top alternative only if both scores are positive.
  If not, keep the v1 choice; do not promote the runner-up.
- Separately enable the gate with 22–24 or 15–18 turns remaining. V1 alone
  decides whether to stop, which dice to reroll, and how to score at every
  other decision. No other research candidate is enabled.
- Use the same innovations for all policies on each of 4,096 new seeds,
  913751000–913755095. Replay the first 21 turns in each arm, then integrate
  the final seven turns exactly at both endpoints. Identical endpoints
  cancel; no estimates or fallbacks are used in the tail. This estimates
  an expected policy difference, not an exact optimal early action.
- Infer uncertainty over complete paired streams, including unchanged
  games. Report opening and midgame independently; no selection on this set.

Run from the root with Node 24 and a C++20 compiler:

```sh
bash research/oracle-v58/run_frozen_score_seven_tail.sh
```

The runner asserts no switches outside the intended scoring windows and
checks the combined exact signed sums against the floating summary.

## Results (held out)

| Window | Changed games | Better / worse endpoints | Δ expected final BP/game | Nominal 95% paired interval |
|---|---:|---:|---:|---:|
| 22–24 turns left | 682 / 4,096 (16.7%) | 372 / 303 | +0.01572 | −0.00523 to +0.03667 |
| 15–18 turns left | 1,447 / 4,096 (35.3%) | 727 / 714 | −0.05087 | −0.07578 to −0.02596 |

3,987 unique exact boundary evaluations summed across workers. The opening
estimate is smaller than the earlier four-turn result and does not
independently establish a gain here. This fresh cohort changes both the
seeds and the tail; it does not identify which change accounts for the
different estimate. Midgame is worse even using the stricter two-contrast
Bonferroni interval (approx. −0.0794 to −0.0224).

The worst opening prefix switched Choice 29 to Sixes 24 with 22 turns
remaining (−6.25 BP at the shared tail). The worst middle prefix switched
Fives 10 to Choice 23 and twice passed Straight 20 for Fours 4 (−6.62).
These are differences after following the same policy with the new cards
on those particular prefixes, not conditional regrets at the original decision.
Midgame won more often than it lost, but its losses outweighed its gains.

Do not adopt either gate from this result. Rather than fitting another
broad gate against these same endpoints, use position-specific paired
continuations as targets across independent streams, including both
preserving and spending scarce high-value slots; validate rare losses
out of sample. No production, PR, or player interface changes.
