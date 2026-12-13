# Spend Choice or keep it open?

The previous Straight experiment measured only one direction because V1
scored Straight at every sampled eligible stop. This test deliberately
collects both directions using a different opportunity cost: scoring in
Choice versus scoring in Fives or Sixes. It is not the earlier Choice 25
heuristic, and there is no restriction to three matching dice.

Compare two legal banked positive scores on the same board and roll:
Choice and V1's preferred option among Fives/Sixes. Include only stops
where V1 picks one of these two. In each phase (22–24 or 15–18 turns left)
retain the first eligible stop per V1 game until there are 16 boards where
V1 banked Choice and 16 where it banked a number. This balanced design is
for finding and characterizing errors, not estimating incidence in natural
games. The natural prevalence of the directions need not be equal.

Continue both arms on shared future dice with V1 up to the exact seven-turn
tail. For each of 64 roots, use 16 paired paths to select a switch only if
its estimated benefit is at least 0.10 BP, and 24 disjoint paths to score
that selection. All paths across positions use different seeds. Root-level
means and approximate intervals include zero for unchanged boards; the
table also reports the separate counterfactual of always overriding V1.
Neither is an exact early-game value, a bound, or a full-game test.

```sh
bash research/oracle-v58/run_local_choice_number_pairs.sh
```

The runner fails closed on non-exact endpoints. First pair per worker
is solved independently in cold mode. Frozen results include root state,
both choices, and signed sums for paired endpoint differences.

## Results (held out, expected final Big Points per eligible root)

| Phase | V1 banks | Forced override | Screen switches | Screen gain over V1 (nominal 95% interval) |
|---|---|---:|---:|---:|
| Opening | Choice | −0.385 | 1/16 | +0.022 (−0.021 to +0.066) |
| Opening | Fives or Sixes | −0.248 | 2/16 | +0.070 (−0.038 to +0.178) |
| Midgame | Choice | −0.628 | 0/16 | 0 (unchanged) |
| Midgame | Fives or Sixes | −0.431 | 1/16 | +0.029 (−0.028 to +0.085) |

All four selected alternatives had positive holdout means, but there
is no reliable aggregate gain in any stratum. No held-out loss among
selected roots is not evidence that losses never occur: forcing the
alternative averaged negative in every group, with some root means
below −1.5. Eight cold comparisons agreed, and all 5,120 endpoint queries
in the main panels were exact.

Two opening positions had the same score options (Choice 28 vs Sixes 24),
but their estimated advantages pointed in opposite directions: use
Choice on root 5 (+0.86; nominal root-level interval +0.10 to +1.63),
and Sixes on root 26 (+0.36; −0.28 to +1.00). The differences in scores
alone are inadequate as a trigger. The root intervals are descriptive,
not simultaneous, and the second result is particularly uncertain.
No play rule was adopted. The next step is a predeclared position-feature
screen that distinguishes similar-looking forks, tested on new roots
and then on natural-frequency whole games, rather than picking a rule
from these four selected examples.
