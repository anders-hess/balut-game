# Local normalization for exact scoring edges

Each Bellman score edge changes exactly one category. In the plain
compact quotient, the four sum thresholds depend only on their own row,
and each survival flag depends only on its own row. Leave canonical
fields for unrelated rows unchanged. Normalize the changed row and the
small-point bonus phase locally. The maximum possible remaining additions
equal the parent maximum minus the used category's maximum, so compute
that parent total once per stop table. Reward increments and probabilities
are unchanged. Lattice, attainable-sum and neutral-slot builds are
explicitly excluded from this optimization.

The unchecked build is opt-in. The audit build independently calls the
unmodified general transition on every visited local scoring edge and
requires identical normalized state and reward. The benchmark compares
separate processes on identical first-roll boards and requires exact
integer equality of all action and successor numerators as well as memo
state counts. It rotates which implementation runs first. Report native
offline wall time with eight workers; this is not browser latency.

## Result: exact parity, negligible speed gain

Both builds solved 19 of 24 fresh ten-turn roots and hit the state cap on
five. All 429 action numerators and 970 scoring-successor numerators
matched, along with memo sizes. The edge-by-edge audit passed on four
roots. Median paired solved speedup was 1.003×; mean over all attempts
was 5.15 → 5.05 s, while the solved-only medians were 4.23 → 4.34 s.
Do not promote this transformation on these results. The gain is too
small and inconsistent relative to timing variation. Keeping the original
general normalization as default also avoids divergent code paths in
live arithmetic. Look next at memoized reroll comparisons or consolidating
score successors rather than duplicating category rules.

```sh
bash run_ten_turn_local_scores.sh
node ten-turn-local-scores.mjs --frozen
```
