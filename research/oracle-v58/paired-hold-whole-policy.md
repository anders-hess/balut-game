# Frozen last-reroll hold policy across a full phase window

Base: `0c2683d1c1177c6984a6c4e58f2260779b421f3d`. Node.js 24.22.3 and GNU
g++ 14.2.0. Run from the repository root:

```bash
bash research/oracle-v58/run_paired_hold_whole_policy.sh > /tmp/whole-policy.json
cmp /tmp/whole-policy.json research/oracle-v58/paired-hold-whole-policy-results.json
```

Use seeds 3812500000–3812502047. Run three trajectories on each stream:
v1, the frozen policy in opening only (22–24 turns left), and the frozen
policy in midgame only (15–18). Each candidate may change the dice held
whenever v1 chooses to reroll with one roll left in its window. Every other
decision uses v1 on that trajectory's current state. Dice innovations are
indexed by turn, roll and die position. A changed hold may affect later
states, including which subsequent decisions are eligible.

The checkpoint digest pins all fitted coefficients and the 0.10 BP threshold.
No fitting or selection takes place on this sample. Every trajectory stops
with four turns left and receives the same exact optimal-value calculation
for its own scorecard. Subtract paired integer endpoint numerators before
conversion. The population mean is estimated over the sampled prefixes.
Intervals are nominal 95% paired normal intervals over all 2048 seeds per
window, including games with zero changes. Both comparisons use the same
seeds. Neither measures a combined opening-plus-midgame policy.

The earlier 256-seed pilot assigned one phase per seed and allowed just the
first eligible decision. That pilot also averaged over the current final
roll when valuing holds. Here each trajectory plays out its actual shared
dice stream and can change multiple holds in the same window.

| Window | Hold switches / eligible | Changed games | Mean final BP vs v1 | Nominal 95% interval |
|---|---:|---:|---:|---:|
| Opening | 734 / 5113 | 604 / 2048 | -0.03712 | [-0.08522, +0.01099] |
| Midgame | 2700 / 6944 | 1534 / 2048 | -0.37730 | [-0.44967, -0.30494] |

Opening is inconclusive. Repeated use in midgame lowers expected final Big
Points in this comparison. The separate first-decision pilot estimated +0.07034
BP in opening and -0.05640 BP in midgame. The difference between studies
cannot be attributed to any particular sequence of switches.
