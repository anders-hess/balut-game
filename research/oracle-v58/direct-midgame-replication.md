# Independent replication of the frozen direct midgame scorer

Base a3e2fecdb6f2b27b8ed3ab71ea3b52f863e0eec5. Locked 128 fresh game seeds 4258871000+i (i=0…127), even i at the actual 18-turn v1 stop (primary), odd i at the 15-turn stop (control). The game seeds are distinct across horizons. Positive baseline and at least one other legal positive category are required for a switch. Every root, including scratches and no-ops, has equal weight in its horizon.

Reuse the pilot feature function, archived weights, original order, v1-first ties and +0.10 BP threshold. Frozen pooled16 uses every legal positive candidate, +0.25 BP and its original strong exact-four continuation. Proposals use 4237941000+32i through +15. Only after both decisions are frozen, evaluate the union with v1 on 16 new matched continuation streams 4237931000+32i through +15. These intervals do not overlap any root or one another. A common continuation uses v1 to the seven-turn boundary and an exact integer before-roll value after that. Equal choices have exactly zero paired difference, so duplicate simulations are omitted. Every solved batch must verify exact status and denominator; a resource failure aborts. At the first root requiring evaluation in each shard, independently recompute the first four streams' endpoint values cold.

The direct model's checkpoint SHA-256 is 8783962b2f2752198685bb99830c080900caf86c79153fac2e6255d513495bc0. The runner checks the hash before using the model. No fitting, margin selection or other use of the new evaluation outcomes to select actions. Eight fixed shards of 16. Confidence intervals within a horizon are nominal paired t intervals across its 64 roots. For 18 minus 15, use independent-sample Welch intervals. These include root variation and finite-panel continuation noise; individual midgame differences are estimates.

From the repository root:

```sh
bash research/oracle-v58/run_direct_midgame_replication.sh /tmp/balut-direct-rep > /tmp/direct-rep.jsonl
cmp /tmp/direct-rep.jsonl research/oracle-v58/direct-midgame-replication-results.jsonl
python3 research/oracle-v58/direct-midgame-replication-summary.py /tmp/direct-rep.jsonl
```

Use a fresh checkpoint directory for an independent run. Completed shards are reusable after interruption. Positive or negative results apply to one fixed scoring decision only.

## Results

All 128 starts evaluated. At 18 turns 53/64 were eligible; direct changed 9 holds-fixed scores and pooled16 changed 8. At 15 turns 58/64 were eligible; both changed 9. The figures below include all 64 starts in each horizon. Wins and losses are signs of finite-panel estimates.

| Turns | Contrast | Mean BP per start | Nominal paired 95% interval | Better / worse / equal |
|---:|---|---:|---:|---:|
| 18 | Direct − v1 | −0.00355 | [−0.06635,+0.05925] | 5 / 4 / 55 |
| 18 | Pooled16 − v1 | −0.00050 | [−0.04050,+0.03950] | 4 / 4 / 56 |
| 18 | Direct − pooled16 | −0.00305 | [−0.06913,+0.06302] | 5 / 4 / 55 |
| 15 | Direct − v1 | −0.00957 | [−0.06105,+0.04190] | 5 / 4 / 55 |
| 15 | Pooled16 − v1 | +0.00611 | [−0.04085,+0.05308] | 5 / 4 / 55 |
| 15 | Direct − pooled16 | −0.01568 | [−0.09309,+0.06172] | 5 / 6 / 53 |

18 minus 15: direct vs v1 +0.00602 [−0.07442,+0.08647], pooled vs v1 −0.00661 [−0.06772,+0.05450], direct vs pooled +0.01263 [−0.08818,+0.11344]. The pilot's favorable 18-turn point estimate did not replicate. Neither this comparison nor the horizon contrast establishes an advantage or equivalence. Largest estimated direct losses vs v1: −1.52050 at 18 turns and −1.41578 at 15. Keep this model out of the production policy.

880 exact-seven endpoint evaluations plus 64 cold repeats, with paired streams shared across different choices at a root. Zero unresolved endpoints. An identical recommendation has an exactly zero contrast independent of any panel. Recomputed the first 16 archived pilot starts in parity mode with their original 12-stream panels; both choices, selected model gaps and evaluated gains matched the archived rows. Independently reran the first 16 new starts and compared their JSON lines byte for byte. Model artifact bytes also matched the base Git object. These checks cover the selected fixture roots, not a full second run of all 128 starts.
