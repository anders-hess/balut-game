# Admission test for next-turn exact Big Point prefetch

Test whether state count can spend a four-second offline window more efficiently. The current research baseline starts the two most likely next scorecards in descending probability under V1's exact conditional score distribution. The new route counts the top four up to the exact 250k state cap, allowing at most 750 ms per count from the same deadline. For admissible candidates it estimates compute cost as 100 ms plus 0.026 ms per visited state (an engineering starting point from prior timings, not a bound). It chooses the one- or two-board subset with largest probability mass that fits the remaining estimated budget, then attempts that set in probability-per-cost order. Only completed exact results before the observed cutoff are counted. A missed candidate, timeout or count refusal produces no advice.

Compare on the same 32 fresh V1 streams with paired offline timings and alternating route order. Exact roll weighting accounts for the estimated probability of a prepared result matching; actual hits replay one continuation per board. Compare all action values for overlapping prepared candidates, and check that all gated completed native memo sizes match their exact counts. Count cost is included in elapsed time; reduced wall time may simply indicate that the route gave up earlier. No changes to the game or its default solver.

Reproduce with `bash run_scored_prefetch_cost_gate.sh`; verify frozen summaries and deterministic allocator checks with `node scored-prefetch-cost-gate.mjs --frozen`.

## Results

All 757 compared action numerators matched. Requiring estimated cost to fit avoided long unsuccessful attempts, with a small reduction in probability-weighted availability.

| Next horizon | Exact availability, probability only → gated | Realized hits | Mean observed work | Native timeouts |
|---:|---:|---:|---:|---:|
| 9 | 53.6% → 51.7% | 10/16 → 10/16 | 2.68 s → 2.42 s | 4 → 1 |
| 10 | 16.6% → 16.1% | 4/16 → 5/16 | 3.47 s → 2.08 s | 12 → 0 |

At ten turns the gate made no solver attempt on nine of 16 boards and spent about 1.14 s of its mean work on planning alone. This is a useful candidate for a compute-limited route, not a demonstrated improvement in expected Big Points or production latency. At nine the time savings were smaller and came with slightly less weighted coverage. A fresh test should try stopping after fewer counts or sharing successor subproblems and verify how many previously solved common boards are lost.
