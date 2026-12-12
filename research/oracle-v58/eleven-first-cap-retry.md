# One retry after the first capped scoring successor

Frozen design: use all 48 archived V1 stops with 11 turns left, in original category order. Carry forward the 37 complete roots. Reconstruct all legal successors of each of the other 11 roots, rerun the entire retained-memo first pass, check statuses, exact numerators and memo sizes against the archive, then append exactly its first capped successor. There is no further retry, reranking of partial rows or root replacement. A separate fresh process solves the same successor cold. Both matched arms get one additional 250,000-state allowance per incomplete root. The diagnostic spends up to 500,000 on that successor alone in the standalone cold solver. It has a larger incremental budget and is excluded from the matched comparison.

The existing batch solver reserves unfinished recursive frames against the cap and caches only completed Bellman values. Each warm row starts with at most 250,000 retained entries because the unchanged 500,000 hard cap forces a clear if the entire new allowance would not fit. Thus a warm retry may actually start cold. The cold arm shares the identical first pass by construction and discards the memo for its retry. Each row has a 90-second safety timeout; a worker error invalidates the run. Four roots run concurrently by default. Timings are summed wall times of individual worker rows, not CPU-state counts; the first row includes process initialization. Control roots are archived, not retimed.

For each fully solved stop compare exact integer numerators over the common denominator 7776^30, retaining V1 on ties. All unresolved stops keep V1, with zero intervention effect and unknown optimality gap. The estimand is the original fixed 48-stop cohort under optimal continuation after the category decision, not observed end-to-end play.

From this directory run `bash run_eleven_first_cap_retry.sh /tmp/first-cap-retry` with a dedicated absolute output directory.

## Results

| Arm | Extra exact first successors (of 11) | All exact successors (of 245) | Fully solved stops (of 48) | Proven overrides vs V1 |
|---|---:|---:|---:|---:|
| Archived first pass | 0 | 213 | 37 | 6 |
| Cold retry, 250k states | 0 | 213 | 37 | 6 |
| Retained-memo retry, 250k new states | 5 | 218 | 37 | 6 |
| Cold retry, 500k states (larger budget) | 10 | 223 | 37 | 6 |

The full-cohort intervention gain remained +0.014423 expected Big Points per start in every arm. All 11 archived incomplete roots had at least two capped successors, so retrying just one could not fully solve any of them. Six retained-memo retries actually retained a nonempty memo; five of those succeeded, and all five numerators matched standalone 500k. The other five cleared under the unchanged hard cap. Standalone 500k failed on seed 4258881025 under its state budget, not the wall-clock timeout. Sum of worker time was 77.95 s for cold 250k retries, 71.33 s for warm 250k retries and 106.64 s for larger cold 500k retries. These are descriptive reserve-cloud timings, with nonalternating processing order and other validation processes overlapping. They are not matched wall-clock limits or app latency.

An exploratory follow-up took **all five** archive roots with exactly two capped rows and used the standalone 500k limit on both missing successors. Four became fully solved; V1's category was exactly optimal in all four. The fifth still capped the first successor. This was an additional budget and a selected diagnostic, not a population test or part of the matched comparison.

The retry was not adopted. Extra exact values are useful diagnostics, but this pass found no new better decisions. With several cap-oriented tests now showing little incremental decision upside, prioritize a new opening/midgame decision model calibrated on independent exact scores rather than further increasing this budget by default. Preserve optimal-tail results where already available.

Codex Cloud committed the frozen benchmark before stopping at its usage limit. The benchmark was completed and checked in the reserve environment. Its adapter records an empty starting memo for the legacy cold exhaustion response, which prints only a status; the run explicitly launches a fresh cold process. Generated inputs reproduced byte-for-byte; all retained-memo first-pass statuses, numerators and memo-before counters matched the archive.
