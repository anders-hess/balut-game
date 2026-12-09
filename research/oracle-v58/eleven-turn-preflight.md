# Eleven-turn first-roll coverage under a 250,000-state cap

Extend the exact scorecard-count preflight to eleven turns, retaining the
same compact key, transitions and distinction between finite count and
a cap breach. At two rerolls remaining the reference considers every
legal scoring successor, so the complete unique nonterminal successor
count is the number of memo entries. An exceeded state cap is not a
claim that the position is mathematically unsolvable. Accepting a state
count is not a wall-clock guarantee.

For 48 fresh V1 streams, count under the 250,000-state budget and solve
every admitted first roll. On rejected boards, count only up to 500,000
to profile a wider budget; do not time the hypothetical larger solve.
Sample rejected boards using actual capped native calls. Check admitted
counts against the solver exactly, and sample cold ten-turn successor
values using a separate batch entrypoint.

For each solved root, compare optimal play on that turn against V1
playing that entire turn. Integrate V1's final scoring choices over both
fair rerolls, then use the same mathematically optimal ten-turn
continuation for both. Separate regret of the first action from later
choices. When including capped roots, set incremental effect to zero
under a *common theoretical exact-ten continuation*; this is not a
measured fallback policy or whole-game test. All timings are offline
and no live app changes are included.

## Results

The preflight admitted and the solver solved **10/48** at 250,000 states.
The other 38 exceeded the cap; all four sampled native rejection checks
agreed. Six cold successor values matched. Exact key profiles would fit
4/48 at either 100,000 or 150,000 states and 27/48 at 500,000, including
17 not solved by this test. Count latency was 435 ms median / 555 ms p95
under the 250,000-state preflight, and the admitted exact call took
5.01 s median, excluding the preflight.

The optimal policy strictly beat V1's eleventh-last turn on every solved
root. Mean gain was **+0.09940 expected final Big Points** among solved
roots: +0.04734 from the first decision and +0.05206 from later choices.
The incremental gain was +0.02071 across all 48 only under the common
theoretical exact-ten continuation and no eleven-turn change on capped
roots. This is coverage-limited evidence at the last turn of the defined
midgame, not broad midgame superiority or an app latency result.
Next measure actual solves and expectation at the wider cap on a disjoint
cohort.

```sh
bash run_eleven_turn_preflight.sh
node eleven-turn-preflight.mjs --frozen
```
