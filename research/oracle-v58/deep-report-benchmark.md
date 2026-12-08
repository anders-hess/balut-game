# Player Big Point estimates with seven versus eight exact ending turns

The research report can now try an exact eight-turn ending.
If a boundary calculation hits its state or time budget, the
entire report is recomputed at seven turns on the identical
paths, and the Danish text says so. It never mixes horizons
between options. Invalid data, failed subprocesses and
unexpected errors still fail closed. Every value shown at
the original earlier position remains labelled an estimate.

The matched offline benchmark reuses the same eight independently
cross-checked 12–14-turn fixtures and 32 common paths per
action as the original report benchmark. It compares all 127
actions, exact optimal root values for calibration, and full
render times. Seven is the original batch build; eight uses the
extended one (250,000 states per endpoint, 120 s process budget).
This is a fixed-work comparison, not equally fast variants or
a phone/device benchmark. The seven-turn run reproduces the
archived action-gap error, boundary count and best-move count.

Checks cover the eight-turn label, whole-report state/time
fallback, identical fallback output to a direct seven-turn
report, and unexpected error propagation. All ten existing
action-impact report tests also passed.

## Results

| Exact ending | Mean error in gaps between actions | Exact best shown first | Median offline time | Slowest |
|---|---:|---:|---:|---:|
| Seven turns | 0.1165 BP | 3/8 | 18.8 s | 38.3 s |
| Eight turns | 0.1060 BP | 3/8 | 36.2 s | 73.1 s |

All eight reports completed at the requested horizon, with
1,609 exact eight-turn values and no fallback. Mean error in
the gap between options fell by 9%, but mean regret of the
top-ranked move did not improve (0.0456 to 0.0465 BP). In this
sample the modest precision increase does not justify nearly
doubling the time. Keep eight optional for research, not a new
default. Next compare at equal runtime (for example 16 paths
with eight exact turns versus 32 with seven) before considering
a change to the interactive report. The live app is unchanged.

```sh
bash research/oracle-v58/run_deep_report_benchmark.sh
node research/oracle-v58/deep-report-benchmark.mjs --frozen
```
