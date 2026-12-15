# Full cohort audit: opening full house 55566

This audit includes all 18 switched scorecards from the frozen 8,192-game benchmark, with no selection on trajectory result. It compares immediately scoring Full House 27 with the frozen policy's last reroll holding 555. It estimates the benefit for those scorecards, not for other hands or continuations.

Each scorecard uses 32 fresh future-roll streams, disjoint across scorecards and from prior tests. All 36 ordered outcomes of the last reroll are weighted exactly (five other full houses, ten four-of-a-kind, one five-of-a-kind, twenty others). Both arms then follow the frozen same policy to the common exact seven-turn solver. As a validation, the direct continuation and actual forced reroll must agree for each outcome on the first future stream per scorecard. Shared queries also match 56 cold exact checks across 3369 per-scorecard distinct endpoint boards. Only immediate dice weights and the final seven turns are exact.

## Results

Mean across equally weighted scorecards: 0.17891 expected Big Points, approximate between-scorecard 95% interval [0.01423, 0.34358], positive point estimates in 12 of 18. This interval treats the scorecard as the unit and includes simulation noise, not 36 independent dice observations. Individual intervals are descriptive, not corrected for multiplicity.

The largest negative realized trajectory in the original benchmark (seed 931704763) gives -0.23591 expected Big Points here, interval [-0.77146, 0.29965]. This is a new estimate, not the previous single trajectory loss or a worst-case bound.

| Seed | Rounds remaining | Stop minus reroll | Approx. 95% interval |
|---|---:|---:|---:|
| 931701052 | 22 | 0.12728 | -0.41924, 0.67380 |
| 931701786 | 23 | 0.54963 | 0.08774, 1.01152 |
| 931702377 | 23 | -0.16940 | -0.64961, 0.31080 |
| 931702443 | 23 | 0.36748 | -0.26521, 1.00018 |
| 931702600 | 24 | 0.53426 | -0.00711, 1.07562 |
| 931703262 | 23 | 0.75934 | 0.24826, 1.27042 |
| 931703794 | 24 | 0.15319 | -0.69952, 1.00590 |
| 931703848 | 23 | -0.41718 | -1.16477, 0.33042 |
| 931704531 | 22 | 0.13282 | -0.29680, 0.56244 |
| 931704763 | 22 | -0.23591 | -0.77146, 0.29965 |
| 931705327 | 23 | -0.26153 | -0.85196, 0.32891 |
| 931705904 | 23 | -0.29014 | -0.92992, 0.34965 |
| 931706327 | 22 | -0.09550 | -0.75617, 0.56518 |
| 931706804 | 24 | 0.52723 | 0.05990, 0.99455 |
| 931708637 | 23 | 0.22417 | -0.27586, 0.72419 |
| 931708715 | 24 | 0.24970 | -0.24078, 0.74019 |
| 931708793 | 23 | 0.56446 | -0.11154, 1.24047 |
| 931708884 | 22 | 0.50041 | -0.09848, 1.09929 |

## Decision

Research-only. This reuses the benchmark's scorecards and independently changes only the futures. It is not a new whole-game replication, nor evidence for a blanket change to the live policy. The original rule changed only 18/8,192 games and did not demonstrate a secure whole-game gain. Keep the current policy and test a more frequent opening or midgame choice next.

Run: `node local-opening-full-house-cohort.mjs /path/to/exact-boundary-batch > local-opening-full-house-cohort.json`. The exact helper uses integer compact-reward before-roll hold-lattice with depth limbs, batch unit holds and hold max lattice.
