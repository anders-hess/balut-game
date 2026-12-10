# Paired simulation gaps at eleven turns

Use the same 16 held reference positions and 391 legal actions as the
fixed-schedule calibration. For each option, force it at the root and
play V1 thereafter, using the same future dice innovations as V1's
root choice. Share identical suffix states only within one dice stream.
Keep both score-cell ordering and physical dice ordering to preserve
V1 ties. Check some outputs against replay without the path memo.

Compare 16 and 32 common paths per action. Measure estimated Big Point
differences from V1's action against exact optimal-continuation differences.
A gap estimate may be biased by the use of V1 after the first decision
even with no sampling error. Estimate the variance of paired differences
and compare it with the sum of the two marginal variances: the latter is
what would be expected for independent streams, not a second run.
These are empirical diagnostics, not mathematical bounds.

The experimental confirmation rule selects one challenger on the first
16 paths, then compares it to V1 on the disjoint remaining 16. Override
only if the estimated improvement is at least 0.1 BP and the nominal
interval lower endpoint is positive. No general guarantee of coverage
or improvement is claimed. Selecting the leader on all 32 without
holding out pathways is a separate, ungated diagnostic. Timings are
offline; no app changes.

## Results: less sampling noise, but no safe switch

| Paired paths per action | Gap error vs V1 | Mean value bias vs optimal | Median offline time |
|---|---:|---:|---:|
| 16 | 0.337 BP | −0.596 BP | 0.60 s |
| 32 | 0.217 BP | −0.639 BP | 0.88 s |

For 32 paths, paired sample variance was 2.05 BP² versus 9.08 BP²
under the uncoupled variance calculation, a **77.4% reduction**. All
41 ordinary replay checks matched. The remaining observed gap error
was still higher than the two-adaptive-turn feasibility-gap diagnostic
on the same roots (0.133 BP). Their absolute values have different
interpretations and bias: neither is an estimate with an optimal-play
error certificate.

Taking the 32-path leader blindly beat V1 on one root and lost on
ten, averaging −0.05334 BP against V1's first action in the exact
reference. The disjoint confirmation rule made no changes; do not
promote the estimator to decision-maker. Next isolate two effects:
additional sampling noise versus mismatch between simulated V1 and
optimal continuations, e.g. by using a shared short exact tail at a
fixed higher precision budget.

```sh
node eleven-turn-paired-gap.mjs
node eleven-turn-paired-gap.mjs --frozen
```
