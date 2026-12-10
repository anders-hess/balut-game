# Compact exact turn data

The combined export included both the raw scoring successor values and the
optimal action sets on later rolls. The latter are redundant: the score
values can reconstruct each later numerical value and therefore all exact
ties. Compile a separate, opt-in successor-only export and omit the 504-row
optimal set table. Keep the first-roll numerators and the exact successor
values. The combined build remains the reference and the default for this
research wrapper.

On 24 boards selected by a fixed stride from the independent holdout:

| JSON value fields | Prior combined export | Successor-only |
|---|---:|---:|
| Typical payload | 19.59 kB | **7.43 kB** |
| Median native solve and JS validation | 0.742 s | 0.732 s |

Total value data fell **61.6%**. The modest elapsed difference is not a
material speedup: the native Bellman recurrence still dominates. Size
includes first-roll numerators, the denominator and scoring values, plus
the later optimal table when present; it excludes timing metadata and
transport framing. Times are offline, not browser measurements.

All 536 first-roll numerators and 147,168 later action values matched across
12,096 positions, as did their optimal ties and spot-checked Danish reports.
A one-state cap produced a resource failure and no report. This comparison
used the same numeric reconstruction on both arms; it supplements rather
than replaces the separate [cold-solver parity tests](eight-turn-impact-checks.md).

Reproduce with `bash run_compact_turn_impact_checks.sh`; check
[frozen output](compact-turn-impact-checks-results.json) with
`node compact-turn-impact-checks.mjs --frozen`. This remains research-only.
The next strategic test is whether starting exact play nine turns from the
end adds measurable gain at a realistic computation budget.
