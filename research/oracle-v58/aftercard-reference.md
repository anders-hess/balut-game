# Reference labels for competing scorecards

Select natural stops on the frozen prefix policy, with known dice. Form exactly one ordered contrast: the runner-up positive category by V1 BPIV minus V1's actual top scoring choice. Require the BPIV gap to be at most 0.25. These are competing legal destinations of the same observed roll; the immediate aftercards are deterministic. There is no random current die to approximate. The suffix uses the same frozen scoring and V1 hold/stop for both aftercards through the exact seven-turn boundary.

Scan 96 consecutive prefixes from 940301000, at 22–27 and 12–21 remaining. Freeze four comparisons per phase before calling the solver, preferring distinct category pairs and fields with a deterministic hash tie-break. Require distinct prefix seeds and starting scorecards. The two panels each use 32 fresh paired suffixes per comparison. For root index i the first uses 940401000+128i through +31, and the independent control uses 940501000+128i through +31. Neither panel chooses or changes a comparison. Each suffix uses identical physical dice innovations across its two aftercards. The exact solver deduplicates boundary cards and cold-checks one numerator per root per panel. Intervening policy trajectories are simulated.

The JSON stores the initial position, both scoring actions and BPIVs, both aftercards, the frozen scorer's category, suffix identifiers and every paired BP difference. For subsequent training, group both panels and all contrasts of a starting card together, or reserve this entire fixture for diagnostics. Independent suffix panels on the same boards measure label repeatability; they do not establish generalization to new boards. No model was fitted.

Reproduce from this directory with `bash run_aftercard_reference.sh > /tmp/reference.json` and `python3 aftercard-reference-report.py /tmp/reference.json` (SciPy). The phase intervals below use independent within-root Monte Carlo variances and Welch t degrees of freedom conditional on the fixed four roots. Row intervals use 1.96 paired standard errors.

| Phase | Eligible stops | Same rank across panels | First panel BP (95%) | Independent control BP (95%) |
|---|---:|---:|---:|---:|
| Opening | 161 | 2/4 | +0.092 [−0.221,+0.405] | −0.493 [−0.790,−0.197] |
| Midgame | 222 | 2/4 | +0.004 [−0.171,+0.178] | +0.009 [−0.162,+0.180] |

Positive values favor the fixed challenger. At opening seed 940301064, Sixes versus Choice went from +0.138 to −1.097 BP (control interval −1.631 to −0.562). This was the largest control loss. Only two of the eight single-root control intervals excluded zero, both favoring V1. The fixture contains 512 paired differences; retaining their magnitude and variance preserves information that a hard winner label discards. The small, deliberately diverse panel cannot establish a policy improvement.
