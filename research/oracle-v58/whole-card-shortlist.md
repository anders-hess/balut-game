# Equal-budget test of two action shortlists

The whole-card predictor was not strong enough to choose a move
on its own. This test asks whether it suggests a better set of
choices than the existing two-adaptive-turn feasible schedule.
It keeps V1 as the control, compares three non-V1 alternatives
per predictor, and uses untouched trace and continuation seeds.
There are eight first-roll boards at each of 28 and 22 turns
remaining, and eight actual V1 scoring decisions at 17 turns.

Both slates see the same 48 random paths per action, with V1
playing until an exact final-four endpoint. Independently
check each slate's leading alternative on 96 new paths and
exact final-seven endpoint, even if it missed the screen gate.
An override would require at least +0.075 BP with a positive
nominal screening interval, then +0.05 BP with a positive
independent interval. The paired comparison of the two nominees
also uses the same continuation dice. Shared actions are evaluated
once, so the two slates are compared at the same per-action budget.

Only endpoint values are exact. The two nominees are not compared
as complete strategies, and these conditional BP estimates are not
demonstrated gains in whole games.

## Results

The two slates nominated the same action on 16 of 24 boards.
The schedule nominated one action past screening and the
whole-card slate two; none passed the independent confirmation.
Forced nominees averaged −0.136 and −0.131 BP relative to V1,
respectively. The paired difference was +0.005 BP in favor of
the whole-card slate (nominal −0.036 to +0.046). Neither
positive signal justified adopting a move or changing the slate.
The test calculated 3,819 exact four-turn endpoint values and
4,439 exact seven-turn values, with no estimated fallback.

The earlier success at *including* a good move on archived
12–14-turn boards did not translate to safely selecting one
earlier in the game. Keep V1 for all tested situations. For a
next engineering pass, prefer a selection method with stronger
evidence or reduce the cost of the exact 8–10-turn boundary,
rather than retuning these margins on the same positions.
The app is unchanged.

```sh
bash research/oracle-v58/run_whole_card_shortlist.sh
node research/oracle-v58/whole-card-shortlist.mjs --frozen
node research/oracle-v58/whole-card-value-audit.mjs --frozen
```
