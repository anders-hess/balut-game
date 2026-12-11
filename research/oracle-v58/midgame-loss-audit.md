# Causal continuation audit of extreme paired games

Selection was fixed by the signed expected final BP differences already
archived in the 512- and 1024-pair studies: the most negative and most
positive game from each are the four cases. These are selected examples,
not estimates of failure rates. Before drawing any new continuations,
the runner replays v1 and the unchanged pooling policy, asserts all
original overrides and both exact endpoint numerators, then replays
the same actual dice with only the first override permitted.

At each overridden decision on the full model path, score both actions
from that identical scorecard/dice state. Draw 128 fresh paired streams
from a new seed namespace. V1 controls play through its stopping point
with five turns left, then an exact category choice and fully optimal
four-turn ending. This is the same continuation evaluator used by the
frozen 16-scenario selector. The nominal paired intervals are formed
from 16 disjoint group means of eight streams. They concern that
continuation policy, not full mathematical optimality from midgame,
and are not multiplicity-corrected or representative of new games.

| Archived game | Full trajectory BP vs v1 | Only first override BP vs v1 | Increment from remaining overrides on that path |
| --- | ---: | ---: | ---: |
| 3920000352 | −5.9503 | −1.8669 | −4.0834 |
| 3920000049 | +6.3886 | +6.3886 | 0 |
| 3930000960 | −6.7361 | −6.7413 | +0.0053 |
| 3930000012 | +6.8122 | +6.8122 | 0 |

Neither game's second override occurs at exactly the same scorecard,
dice and v1 category on the unmodified v1 path. Do not treat the
last column as a standalone effect of making only the second override.
The differences include changed actual continuation play; none is an
expected local gain.

## Evidence at the original decision state

| Seed / turns left / switch | Frozen 16 | Fresh mean | Nominal 95% |
| --- | ---: | ---: | ---: |
| 3920000352 / 17 / Full House → Fours | +0.385 | −0.497 | −0.843 to −0.151 |
| 3920000352 / 15 / Fives → Sixes | +0.734 | +0.234 | −0.082 to +0.550 |
| 3920000049 / 18 / Fours → Fives | +0.523 | −0.056 | −0.364 to +0.252 |
| 3930000960 / 18 / Fives → Choice | +0.429 | +0.242 | −0.131 to +0.615 |
| 3930000960 / 15 / Fives → Choice | +0.595 | +0.513 | +0.318 to +0.708 |
| 3930000012 / 17 / Sixes → Choice | +0.866 | +0.571 | +0.270 to +0.872 |

A bad local recommendation under the model's own continuation is
evident in the first Full House-to-Fours example: the fresh paired
test reverses its sign without changing the model of subsequent play.
The largest observed trajectory loss is not evidence that both
Fives-to-Choice overrides were poor; one is inconclusive, and the other
still helps conditionally in the larger paired reevaluation. That
example cannot justify banning the switch or changing the objective.
A predeclared next experiment could spend more independent paired
draws specifically on near-margin (0.25 to 0.60 BP) switches and
compare with unaltered pooling on fresh positions, then require
a gain over the original policy in fresh whole games before adoption.
Keep exact recommendations above any statistical rule.

From this directory with Node 24 and GNU g++ 14 run
`bash run_midgame_loss_audit.sh | cmp - midgame-loss-audit-results.json`.
Case index 2 was rerun independently from a fresh compilation and
matched the corresponding record exactly.
