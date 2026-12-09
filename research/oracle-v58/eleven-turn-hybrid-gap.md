# Replacing the final four simulated turns with exact expectations

Re-use the same 391 actions, 16 reference boards, and 32 common dice
streams per action as the paired V1 simulation. Force the nominated
first action, play V1 until four turns remain, then replace the simulated
tail with its exact optimal turn-start value. This changes both the
continuation policy and the variance contributed by the tail. The
result remains an estimate of a restricted policy (V1 plus exact four),
not the exact optimal value from eleven turns.

Deduplicate tail keys using exactly the input fields consumed by the
native solver, after V1 play stops. Batch the unique boards with a common
exact resource budget. Compare one first and one last boundary per root
against cold standalone values. Use the same exact eleven-turn
reference and score board-relative gaps versus V1's first action.
Rank diagnostics have no independent confirmation and are not intended
to replace that action. Hybrid timing includes rollouts, batch solving
and reporting, excluding cold parity spot-checks. The archived V1
timing used a different memoization path; its absolute latency is a
separate benchmark, not a simultaneous speed comparison.

## Results: better point calibration, still worse choices than V1

The exact-four variant reduced mean action gap error from **0.217 to
0.181 BP** and mean signed underestimation from −0.639 to −0.420 BP.
There were 3,289 unique final-four keys among 12,512 action paths; all
32 cold parity checks matched. The complete hybrid calculation took
0.85 s median and 1.31 s p95 with eight offline workers.

The hybrid highest estimate chose an exact best move on five of 16
boards (the V1-only estimator did so on six; V1's own first move on
ten). Compared with V1's first move under the common exact optimal
continuation, it averaged **−0.03979 BP**, and ten switches were worse.
The gain in point calibration does not justify switching actions.
The two-adaptive-turn feasibility-gap diagnostic was still closer
(0.133 BP in this sample), but those are differences of lower bounds,
not point predictions, and they also failed to beat V1. Do not promote
either to a recommender. A possible next test is a predetermined
two-action shortlist plus fresh confirmation, which can buy more
samples per action without increasing work for all alternatives.

```sh
bash run_eleven_turn_hybrid_gap.sh
node eleven-turn-hybrid-gap.mjs --frozen
```
