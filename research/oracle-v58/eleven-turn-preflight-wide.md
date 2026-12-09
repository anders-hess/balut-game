# Wider eleven-turn budget on fresh first rolls

Re-run the gated, exact eleventh-turn benchmark on 40 disjoint V1 game
prefixes at 500,000 states. Within the same cohort, classify admitted
roots by the exact key count: either at most 250,000, or only admitted
by widening to 500,000. Run the exact native solver for every admitted
root. Within the wider mode, check selected successor values by
re-solving them in cold standalone ten-turn processes with explicit
first-roll expectation. Confirm that failed sampled probes hit the
actual state cap. A second count can indicate the capacity of a
hypothetical 750,000-state solver without claiming the solve ran.

Point gains compare V1's entire eleventh-last turn against optimal play,
with the same mathematically optimal ten-turn continuation after that
turn. On skipped roots the incremental gain is zero only by definition
of that theoretical comparison, not because bounded fallback in the
app was tested. Timing is native offline with eight workers and does
not include first-roll replay or subsequent turns.

## Results

| Memo states | Exact solves | Strict gain vs V1 | Mean expected final BP gain | Median native solve |
|---|---:|---:|---:|---:|
| At most 250,000 | 12 | 12 | +0.05565 | 4.42 s |
| 250,001 to 500,000 | 20 | 19 | +0.07719 | 12.32 s |
| All under 500,000 | 32 | 31 | +0.06911 | 9.13 s |

The remaining eight breached the cap. A 750,000-state count admitted
six more, without running their exact solves. All 32 admitted memo
counts matched, as did 16 cold successor numerators and two audited
native cap rejections. Preflight latency was 0.72 s median at 500,000;
admitted solve p95 was 17.26 s excluding preflight.

The incremental gain across all 40 was +0.05529 expected final Big Points
only under the theoretical common exact-ten continuation. The wider tier
demonstrates more useful exact reference positions, but its timing is
not suitable for interactive advice. Use those reference positions to
measure cheaper action estimates or bounded recommendations, not to
default to the higher cap. No live app changes.

```sh
bash run_eleven_turn_preflight.sh --wide
node eleven-turn-preflight.mjs --wide --frozen
```
