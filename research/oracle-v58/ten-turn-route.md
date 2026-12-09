# Measured tenth-turn route with state preflight and fallback

On 32 disjoint V1 streams, compare actual offline calls with and without
the packed flat state preflight, rotating order within each pair. The
direct route tries the ten-turn exact solver at 250,000 states. The gated
route counts first, returning the same unresolved classification if the
key budget is exceeded, otherwise running the same solver. A preflight
timeout is not a state-cap verdict: it goes to the normal bounded solver.

Either route uses V1 for a turn when it fails, then tries exact nine at
150,000 states and exact eight at 100,000 states on subsequent turns.
The fallback board is the observed same-stream successor to V1 play:
it is not a claim about all other scoring successors. Stop the benchmark
on the first exact recommendation. Exact-output parity covers the
denominator, legal action numerators and scoring successor numerators
through a SHA-256 digest. The fallback's first V1 choice is also compared.

All timings are offline with eight workers. They include actual
preflight, subprocess, action-value handling and the first V1 fallback
recommendation. Prefix and same-stream successor construction is setup,
not part of recommendation latency. Cumulative timings sum separate
recommendations across turns, not a single wait or full game time.

## Results

Both routes delivered the same exact output on all 32 streams: 22 at ten
turns, six recovered at nine, and the remaining four at eight. There
were no preflight or solver timeouts and no disagreements in exact
numerators or recorded V1 moves. That is sampled parity, not a proof of
recovery coverage or a claim of whole-game gain.

| Measured offline latency | Direct | With exact preflight |
|---|---:|---:|
| Initial ten-turn request, mean | 4.79 s | 2.91 s |
| Initial ten-turn request, median | 4.72 s | 2.62 s |
| Initial request that hit cap, median (10) | 6.85 s | 0.41 s |
| Initial request solved at ten, mean (22) | 3.83 s | 4.05 s |
| Sum of recommendation calls across turns, mean | 6.03 s | 4.16 s |

The gate improves the losing path substantially but costs admitted roots
about 0.22 s on average here. Initial all-root p95 was still 6.63 s.
Neither absolute speed nor the tested state caps are release-ready from
this data. Next priority is reducing admitted solve latency without
altering per-action values. No live app or recommendation policy changes.

```sh
bash run_ten_turn_route.sh
node ten-turn-route.mjs --frozen
```
