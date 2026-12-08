# Fifteen-turn exact frontier: the state budget binds

The opt-in `ORACLE_FIFTEEN_INTEGER` build supports up to 15 turns.
Ten 64-bit limbs cover the existing conservative 591-bit bound
(`13 * 3 * 15 + 6`). The default seven-turn build is unchanged.
The wider build uses the same integer probabilities, maximization,
and legal action checks. It reproduces all 28 exact action
numerators, the denominator, and 1,870,103 states on archived
14-turn root 236001005.

## Fixed-budget result

| Rerolls remaining | Roots | Exact | State cap | Time cap |
|---|---:|---:|---:|---:|
| 0 | 3 | 0 | 3 | 0 |
| 1 | 3 | 0 | 3 | 0 |
| 2 | 3 | 0 | 3 | 0 |

All nine unmodified V1 trace positions hit the 3,000,000-state
limit before the two-minute per-root deadline. Maximum recorded
peak RSS was 439,996 KiB. No value or recommendation was returned
for a capped root, and there is no 15-turn optimality or V1
regret claim. The sample uses the fixed Choice25 transfer seed
range at a different horizon; it is a capacity diagnostic, not
independent strategy evidence. The earlier 14-turn benchmark
solved 7/18 at the same limits, on different roots.

Reproduce from the repo root:

```sh
ORACLE_FRONTIER_TURNS=15 bash research/oracle-v58/run_fourteen_turn_holdout.sh
ORACLE_FRONTIER_TURNS=15 node research/oracle-v58/fourteen-turn-holdout.mjs --frozen
node research/oracle-v58/fourteen-turn-holdout.mjs --reference-frozen
bash research/oracle-v58/run_integer_tail.sh --checks
```

The exact default-build suite matched 170 independently computed
JS action values, including negative terminal BP and cap handling.
There are no 15-turn cross-reference values: the reference runner
rejects an empty solved set. Prefer reducing the number of distinct
states or isolating cheaper subproblems before calling the wider
build practical. Nothing changed in the app.
