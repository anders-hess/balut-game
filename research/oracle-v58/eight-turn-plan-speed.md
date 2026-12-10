# Faster exact plans with eight turns remaining

The whole-turn plan contains exact first-roll action numerators plus the
optimal action sets for all 252 dice histograms at each of the two later
stages. This lets the engine reuse a single solve for the rest of the turn,
even if the player chooses a different hold. Later plan entries contain
optimal action IDs and exact ties, not the numerical values of other options.

The experiment applies two existing exact kernels from the batch solver
(the unit-hold transform and the hold-maximum lattice) to the whole-turn
solver build. Neither changes the Bellman objective. We compared both
builds on every fourth board of the 128-board independent holdout, preselected
by seed. Each pair ran sequentially, with build order alternating. The
full-plan timing includes process startup, decoding and validating the
504 later entries, and all exact first-roll outputs.

| 32 positions | Prior build | Tuned build |
|---|---:|---:|
| Median elapsed | 1.018 s | **0.711 s** |
| 95th percentile | 2.810 s | **1.879 s** |
| Maximum | 3.048 s | **1.920 s** |

Median within-board speedup: 1.44×. All 735 root action numerators,
16,128 later table entries and state counts matched exactly, including ties.
Independent cold queries matched both later stages on four boards. The
cached lookup itself was well under a millisecond in this offline loop and
did not call the solver again. Typical serialized later table size was 12.2
kB. This is native CLI latency on a cloud worker, not a browser or iPhone
measurement. The slower positions still take a meaningful amount of time.

Next: use the same solved scorecard values to recover numerical Big Point
differences for all legal choices on later rolls, then measure that added cost.
Do not confuse the compact optimal-action plan with a full point-impact report.

Run `bash run_eight_turn_plan_speed.sh`, or validate the
[frozen output](eight-turn-plan-speed-results.json) with
`node eight-turn-plan-speed.mjs --frozen`. No app or default build changes.
