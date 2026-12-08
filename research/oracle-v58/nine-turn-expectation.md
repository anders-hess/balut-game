# Does an exact ninth finishing turn help?

On 48 new V1 game prefixes, compare optimal play with nine turns remaining
to playing that turn with V1 and solving the final eight exactly. Begin from
the same revealed first roll. Enumerate V1's whole-turn scoring outcomes
including ordered dice where tie-breaking matters, and use the exact
Bellman value of each ending scorecard. No future dice are sampled.
An independent eight-turn solver matched all 16 spot-checked successor
numerators. We did not tune any choices to the cohort.

All 48 positions solved at the 250,000-state limit. The earlier exact start
gave **+0.06965 expected Big Points**, strictly better on 44 boards and tied
on four. The largest gain was +0.43254. +0.02866 came from optimizing the
first choice and +0.04099 from later choices. These are exact differences
on the selected boards, not a realized whole-game gain or proof of coverage
on all boards.

| State budget | Positions covered | Mean gain with eight-turn fallback |
|---|---:|---:|
| 100,000 | 30/48 | +0.03742 BP |
| 150,000 | 42/48 | +0.06204 BP |
| 250,000 | 48/48 | +0.06965 BP |

The lower-cap rows are counterfactual classifications from the actual
state counts at the higher cap, not separately timed runs. They assign
zero *incremental policy gain* when using V1 on the ninth turn and the
same exact final eight; they do not assign an optimal value to a capped
position. The largest exact root used 227,437 states. Actual eight-worker
offline solve median was 2.50 s (95th percentile 5.06 s) at 250,000 states,
not app or device latency. A practical limit and coverage need validation
on an independent cohort.

Run `bash run_nine_turn_expectation.sh`; check
[frozen output](nine-turn-expectation-results.json) with
`node nine-turn-expectation.mjs --frozen`. The two archived eighth-turn
checks and the original worker entry point still pass. No app changes.
