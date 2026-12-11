# Eleven turns left: coverage and value of exact scoring at a v1 stop

Fixed 48 consecutive seeds 4258881000–4258881047, four shards of 12, two simultaneous workers. All holds and stops and all prior scores are v1. At the actual stop verify v1's category against the normal recommendation entrypoint and score each open category using the game column placement rule, including zero scores. One stop per seed, no eligibility filter. Target is expected **total final Big Points** after scoring with ten optimal future turns. The before-roll denominator is 7776^30.

Before measuring the cohort, reconstruct the first archived eleven-turn score pair and require the two ten-turn successor numerators to match the archive both with shared memo and cold. Replay the first archived ten-turn cohort root including its cold checks and compare the complete fixture line. In the actual cohort each aftercard gets a separate cold integer query, without cross-card or cross-root caching. The cap is 25,000 states or 30 seconds per successor; a resource failure is recorded for that action and the others still run. Abort on any unexpected error. Switch only at fully solved roots, and keep v1 on a top tie. A fallback has exactly zero intervention gain; its opportunity cost relative to the unknown best category remains unknown.

From the repo root:

```sh
bash research/oracle-v58/run_exact_category_eleven_cohort.sh > /tmp/eleven.jsonl 2>/tmp/eleven-times.jsonl
cmp /tmp/eleven.jsonl research/oracle-v58/exact-category-eleven-cohort-results.jsonl
python3 research/oracle-v58/exact-category-eleven-summary.py /tmp/eleven.jsonl
```

Per-root decision times go to stderr, keeping timing noise out of the result fixture. They measure all successor solves including process overhead, excluding the v1 prefix and validation preflight. Intervals below are nominal paired t intervals across sampled starts; individual fully solved root comparisons are exact. The exact-only interval conditions on completion within this budget.

## Coverage and policy result

48 starts reached 48 v1 stops, comprising 245 legal scoring actions. Two successors were exact (0.82%); 243 hit the state cap and none timed out. Two roots had exactly one solved category each; 46 had none. All-action coverage was 0/48. The two solved actions were Choice at 4258881011 (3.731443 expected final BP; v1 scratched Straight) and Choice at 4258881017 (8.464263; v1 also selected Choice). Neither gives even a paired exact comparison to a different category at that stop.

The conservative policy retained v1 on all 48 roots, hence the fixed-cohort intention-to-test gain was exactly 0 BP/start, with 48 equal policy outcomes. There were zero positive-to-positive, positive-to-scratch, scratch-to-positive or scratch-to-scratch overrides. Conditional regret among fully solved roots is undefined (empty denominator); there is no estimate here of the gain an unrestricted exact scorer could achieve. A degenerate t interval from 48 zeros cannot establish zero opportunity or zero population gain.

Per-root decision wall times on this run: median 2.70 seconds, empirical p95 3.38 seconds, sum across the two concurrent workers 131.79 seconds. These are diagnostic offline timings. The 11-turn mathematical difficulty and the effect of using a tenth of the prior cohort's state allowance cannot be separated by comparing studies. The immediate observed bottleneck is the per-card state limit. For a budget experiment, prelock a fresh block, solve each identical set of successor cards at 25k, 100k and 250k states, retain exact integer checks for previously solved cards, and compare all-action root coverage and policy gain at each budget. A pairwise improvement alone is insufficient for this policy.

A second complete build and run repeated both preflight checks and reproduced all 48 outcome lines byte for byte, including both solved numerators and every state-limit status.
