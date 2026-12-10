# A cheap admission test for the tenth exact turn

Use the number of nonterminal remaining-slot patterns:
`product(1 + unfilledSlotsInCategory) - 1`. Every component can range
independently from zero to its current capacity; the excluded vector is the
terminal card. This is a workload feature, not a count of the actual Bellman
memo states, not a bound on Big Points, and not a test of mathematical
optimality. It is independent of the current roll.

On the first 48 archived roots, fit one cutoff per feature to minimize measured
probe effort while retaining at least 95% of the exact comparator's tenth-turn
gain (zero incremental gain for a skipped/failed root under the common
theoretical exact-nine continuation). Compare slot patterns, a reward-state
proxy that tracks category thresholds/survival, and the same proxy multiplied
by attainable-range bonus phases. Freeze the best design rule before reading
the 64-root holdout. The selected rule allows at most **191 patterns**.

| Archived cohort | All attempts: solved / capped | Selected: attempts; solved / capped | Gain per root, all → selected | Mean probe effort per root, all → selected |
|---|---:|---:|---:|---:|
| Design, 48 roots | 39 / 9 | 40; 34 / 6 | +0.07338 → +0.07085 BP | 4.67 → 3.59 s |
| Holdout, 64 roots | 49 / 15 | 54; 44 / 10 | +0.05726 → +0.05561 BP | 4.76 → 3.75 s |

The holdout kept 97.1% of measured incremental expectation and avoided 21.3%
of aggregate probe effort, but discarded five genuinely solvable roots while
skipping only five failures. Attempted-call p95 barely improved (7.91 → 7.76 s).
Savings are a replay over measured offline calls and exclude bonus or policy
work, fallback time, and device-specific latency. Gain is not a measured
whole-game result and assumes the same theoretical nine-turn continuation.

## Fresh native check

On 32 disjoint V1 roots, run every native tenth-turn probe (250,000 states,
16 s guard, same score-value export). The frozen rule would admit 22, solving
18, and skip ten, including eight caps and two exact solves. Without it, 20
of 32 solved and 12 hit the state cap, with no timeouts. Mean measured effort
normalized over all 32 roots was 5.72 s with all calls and would have been
3.39 s retaining only the admitted calls (40.7% less). This is a counterfactual
sum of actual measured probe times, not an end-to-end live route measurement.
Attempted-call p95 would be 8.70 → 7.76 s. Fresh roots did not measure
incremental point gain. The eight-worker results are offline process timings.

Do not adopt the cutoff in the app on this evidence: skipped exact roots are
lost opportunities, and admitted hard roots still take several seconds. It
can serve as a baseline for comparing a cheap pilot that profiles actually
reachable canonical states rather than slot patterns. Retest any improvement
on disjoint roots, including the cost of the gate and the bounded nine-turn
recovery. Skips are unresolved, not mathematically excluded.

Reproduce:

```sh
node ten-turn-admission.mjs --verify
node ten-turn-admission.mjs --verify-fresh
bash run_ten_turn_admission.sh
```
