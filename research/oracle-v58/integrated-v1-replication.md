# Larger end-to-end replication against unmodified v1

Base 22e85b81401469caa2f9c3c5f1caaed80a4d06d3. Prelocked 128 independent paired games (4258841000–4258841127), eight contiguous shards of 16. The untouched policy, solver budgets and definition of each outcome are those of the [32-game pilot](integrated-v1-paired.md). New distinct internal pooled-scorer streams: 4237841000 + 64i + 16(18−t), where i indexes the game and t the remaining turns of the eligible midgame decision. All arms get the same real dice innovations; each plays its own resulting card.

Arms are unchanged v1, exact last seven only, 10/9/8 exact-first category window plus exact last seven, and the frozen combined candidate (opening and midgame positives also enabled). The new window arm omits the opening/midgame overrides without changing any other rule. It isolates their incremental value in the full combination, not the two phases individually. Exact score comparisons keep v1 on ties or unresolved cases. No post hoc calibration or exclusion.

Primary outcome: paired **realized** final Big Points, combined candidate minus unchanged v1. The lower-variance secondary outcomes evaluate expected final score of the respective cards at the shared seven-turn boundary, allowing subtraction only for arms with the same optimal endpoint. These are not paired comparisons against v1's realized tail. Intervals are nominal paired t intervals across game seeds; the additional comparisons are descriptive and not adjusted for multiplicity.

```sh
bash research/oracle-v58/run_integrated_v1_replication.sh > /tmp/replication.jsonl
cmp /tmp/replication.jsonl research/oracle-v58/integrated-v1-replication-results.jsonl
python3 research/oracle-v58/integrated-v1-replication-summary.py /tmp/replication.jsonl
```

Set `CHECKPOINTS` to an existing or new private directory to retain shard rows during a run. In that case the runner rewrites each shard from scratch. The summary rejects incomplete or duplicated seed sets. The first per-shard cases retain the pilot's cold integer checks and cached-v1 parity checks.

## Replication result (128 fresh paired games)

| Realized cohort contrast | Mean final BP | Nominal paired 95% interval | Better / worse / equal |
|---|---:|---:|---:|
| Candidate − unchanged v1 (primary) | +0.28125 | [−0.06366, +0.62616] | 45 / 26 / 57 |
| Exact last seven − unchanged v1 | +0.29688 | [+0.07265, +0.52110] | 33 / 17 / 78 |
| Window plus exact last seven − unchanged v1 | +0.27344 | [+0.01963, +0.52724] | 38 / 21 / 69 |
| Candidate − exact last seven | −0.01563 | [−0.28887, +0.25762] | 24 / 23 / 81 |
| Window plus exact last seven − exact last seven | −0.02344 | [−0.17465, +0.12778] | 11 / 10 / 107 |
| Candidate − window plus exact last seven | +0.00781 | [−0.24002, +0.25565] | 17 / 18 / 93 |

| Shared exact seven-turn conditional endpoint | Mean expected final BP gain | Nominal paired 95% interval | Better / worse / equal |
|---|---:|---:|---:|
| Candidate − exact last seven | +0.16992 | [+0.01294, +0.32690] | 64 / 36 / 28 |
| Window plus exact last seven − exact last seven | +0.06760 | [+0.03089, +0.10432] | 52 / 11 / 65 |
| Candidate − window plus exact last seven | +0.10232 | [−0.05171, +0.25634] | 35 / 31 / 62 |

The primary full-package result again points up but its interval crosses zero. Exact last seven alone had the clearest realized gain. The 10/9/8 category window improved the integrated endpoint, even though its incremental one-tail realized mean was not distinguishable from zero. The earlier-stage scoring overrides together did not reliably improve over the window-only arm. The largest realized full-package loss was −6 on seed 4258841119; the largest expected endpoint deficit vs the tail-only control was −3.21458 on seed 4258841027. These describe specific sampled trajectories, not a population-wide worst case.

Every final-seven decision solved exactly: 2,541 tail-only, 2,546 window-plus-tail, and 2,547 full candidate. The two window arms each solved all 384 scoring decisions exactly at 10/9/8. No fallback and no excluded games. Byte-identical reruns reproduced the first archived pilot fixture and the first new fixture, in addition to the routine cold comparisons and v1 parity checks at each shard start.

Do not ship the package on this evidence. Next focus: audit extreme and typical losses in the earlier category overrides with fresh, multiple paired continuation streams, and test a different early/midgame decision model rather than retuning on this cohort. To resolve the apparent discrepancy between realized and integrated window effects, prioritize the existing variance-reduced same-tail endpoint for scorer attribution; keep realized all-game performance against unchanged v1 as a primary deployment comparison.
