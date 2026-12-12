# Retain completed exact states after a cap abort

This experiment tests *scoring-category choice after V1 chooses to stop* with 11 turns remaining. It does not test the stop decision itself, rerolls, or whole-game superiority. The 48 roots (4258881000–4258881047) and all 245 legal successors are unchanged, including scratches.

The existing shared process clears the entire value memo when a row exhausts its state budget. The opt-in `shared-keep-completed` mode preserves only memoized exact values from that row: the solver inserts an entry only after the Bellman reduction completes (or after the equivalent exact constant-table reduction). A cap exception unwinds the uncompleted recursive calls; their temporary values are not in the memo. The active-frame count is reset after checking the cap invariant. The hard cap remains 500,000, and a horizon change or too little room for the next row's full budget still clears the memo. Neither mode certifies the aborted row. A timeout ends the worker process and cannot preserve its memo.

Each mode gets 250,000 new states per category, with one process per root and the same category traversal. The mode processing order alternates by root. The harness first checks the legacy shared mode against its archived output and then checks exact values across both modes and the cold archive. Any previously unseen numerator is also cold-checked by the standalone solver at a 500,000-state limit. The cap/timeout fixture checks same-horizon reuse and cross-horizon invalidation. The first two results must reproduce byte-for-byte when arm processing order is reversed. At an incomplete stop, the tested policy keeps V1 and has zero *intervention* gain, not zero potential regret. Timing cutoffs are retrospective offline diagnostics, not phone or server limits.

From this directory, run:

```sh
bash run_oracle_eleven_reuse_after_cap.sh /tmp/category-keep
```

**What a single pass can and cannot change.** The two modes are identical up to and including the first cap hit on a given root. Without a retry, preserving that memo cannot turn an incomplete root into a complete one; it can only change subsequent rows, potentially adding a pairwise comparison or reducing the cost of a separately budgeted retry. For production eligibility, the first aborted row still needs an exact retry or a valid certificate that it cannot beat the recommended action. The benchmark explicitly checks the shared first-failure prefix and counts exact pairwise improvements on incomplete roots separately.

## Results (48 fixed roots)

| Metric | Shared, clear at cap | Shared, retain at cap |
|---|---:|---:|
| Exact successors out of 245 | 200 | 213 |
| Fully solved roots out of 48 | 37 | 37 |
| Proved improvements over V1 | 6 | 6 |
| Expected BP gain per start, keeping V1 on unresolved roots | +0.014423 | +0.014423 |
| Incomplete roots with an exact pairwise improvement over V1 | 0 | 0 |
| Median offline wall time | 14.16 s | 13.88 s |

15 category values became exact, two were lost, and all 198 common numerators matched. The first cap stayed at the same row for every incomplete root. The prior aborted memo was reused on 21 following rows; the hard-cap check sometimes forces a later clear, which makes the set of exact rows nonmonotone. The archived results also include 15/25/40-second retrospective cutoffs. The counts shifted slightly but all policy gains stayed identical. These wall times are diagnostics from parallel reserve-cloud processes (some replay/cold checks overlapped); they are not deployment latency claims.

**Decision:** do not adopt as a decision policy. There are no additional recommendations, even though 13 more individual values were available overall. If revisiting this frontier, match an overall budget for two retry strategies and test whether a targeted resume of the *first* failed row proves more optimal choices than spending that compute on new rows. No production or app change.
