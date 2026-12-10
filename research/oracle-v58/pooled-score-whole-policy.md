# Frozen pooled scoring in paired whole-game trajectories

The question is whether the pooled scorer from the blind one-choice
test (7d4d406) improves a policy allowed to intervene repeatedly.
The full sample was fixed at 512 fresh actual seeds 3920000000–3920000511
before inspecting results, with no result-based stopping. Only positive
category-to-category changes when v1 decides to score at turns remaining
18–15 are eligible. Both sides use v1 elsewhere until a shared
fully optimal four-turn finish. At an eligible decision the challenger
uses the parent experiment's unchanged score calculation:
same 16 paired scenarios per category, v1 continues through its
five-turn stopping point, then exact category choice at that stop
and the exact four-turn solver. The best candidate must beat the v1
option by at least 0.25 BP; integer arithmetic implements the gate.
No reroll or stop overrides. A proven full-game optimum would take
precedence over the estimate.

The actual stream is shared by the two observed trajectories. Model
scenarios use a fixed disjoint seed range starting at 4000000000, with
non-overlapping 16-seed subranges indexed by game and turn. The policy
cannot read upcoming actual dice. The recorded outcome is expected final
Big Points conditioned on each observed 24-turn trajectory, integrating
the final four turns exactly rather than drawing a single ending.
This measures whole-trajectory performance at the given operating point,
not variance in actual final scores or an improvement outside the tested
category decisions. Report all games, including games without a change.
No adoption without a positive paired lower 95% bound and acceptable
regressions; even a positive result only warrants testing broader
replication and readiness, not changing the app.

## Result

| 512 paired games | Pooled model minus v1 |
| --- | ---: |
| Mean expected final BP | +0.07181 |
| Nominal paired 95% interval | −0.02526 to +0.16888 |
| Higher / lower / equal final expectation | 115 / 87 / 310 |
| Games with a changed category | 206 |
| Games with multiple changes | 35 |
| Largest gain / loss | +6.38864 / −5.95027 |

The lower confidence bound did not pass the gate. Do not adopt this
policy. The largest trajectory loss is not attributed to either change
in isolation and does not by itself establish a structural failure, but
is far larger than the score model's local intervention margin. The
positive average is compatible with a small gain or loss.

## Reproduction and checks

Run `bash run_pooled_score_whole_policy.sh | cmp - pooled-score-whole-results.json`
from this directory with Node 24 and GNU g++ 14. Set `JOBS=1` for a serial
worker. Passing offsets 0 8 instead yields raw values for a smoke shard.
All sixteen shards completed; the aggregator checks complete contiguous
seed coverage, every recorded gain, and the runner asserts identical
scorecards and terminal values on paired trajectories without model
interventions. Eight pairs were identical across an independent compile
and run with different shard sizes. The parity check
`node pooled-score-whole-parity.mjs /path/to/batch` compares pooling two
eight-scenario panels to one sixteen-scenario panel using exact numerators
on a fresh eligible position. No live app or UI performance was tested.
