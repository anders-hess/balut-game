# Which exact score values should be computed before the last roll?

Measure the best-case coverage from reserving a small number of exact successor values in advance. A cached comparison is possible only when the values of **both** prospective scores are already available. Restrict the experiment to final-roll Sixes-to-Choice disagreements between the existing two-model scoring agreement and V1. Do not assume that Choice should win. Keep V1 timing and holds unchanged.

For 128 new sequential V1 prefixes with eleven turns remaining, enumerate all ordered first-reroll outcomes and the final-reroll histograms. Multiply the exact integer masses of the two rolls on each branch. The cartesian probability mass is `7776^2` per turn; unreachable or nonmatching comparisons contribute zero. Stops on earlier rolls are excluded. Compare choosing values after the first hold versus after observing which dice will be held on the final reroll.

A scoring outcome identifies an exact successor scorecard. Model the possible comparisons as a bipartite graph: Sixes outcomes on one side, Choice outcomes on the other, edge weights equal to their probabilities. At each budget (2, 4, 6 distinct score values), a subset of Sixes nodes implies independent marginal weights for the Choice nodes. Enumerate those subsets and fill remaining spaces with the highest Choice weights. This maximizes the exact probability that **both** endpoints of the realized comparison would be cached. Compare it to choosing the most common individual outcomes. A brute-force check on a fixture verifies allocation parity.

These are coverage ceilings **conditional on the selected values actually being computed in time**. No exact values are computed in this experiment, no cache is integrated and it does not measure end-to-end speed, recommendation quality or whole-game gains. The timing field includes offline construction and complete audit enumeration, not only online allocation.

Reproduce with `node eleven-turn-score-pair-prefetch.mjs`; verify frozen summaries with `node eleven-turn-score-pair-prefetch.mjs --frozen`.

## Results

A matching Sixes-to-Choice disagreement was possible on 57 of the 128 fresh boards, and was reached on **2.73% of turns** in expectation. Conditional coverage of those opportunities:

| Successor values budgeted | After first hold | Before final reroll, knowing its hold |
|---:|---:|---:|
| 2 | 51.4% | 62.7% |
| 4 | 79.1% | 87.6% |
| 6 | 93.2% | 96.5% |

With two values, selecting whole pairs rather than picking frequent outcomes independently improved early coverage from 43.2% to 51.4%. At four values and the later stage, the distinction was negligible (87.52% vs 87.60%). But even that 87.6% is only **2.39% of all turns** and assumes that four exact values finish in time. Later selection has more information and less time to compute. Offline median full analysis was 113 ms, excluding exact successor values.

Do not precompute unconditionally for this narrow case. Next combine the probability weights with actual successor capacity and preparation duration, and test a fixed background time budget instead of counting all selected values as free. Leave V1 available immediately on a miss. No production changes.
