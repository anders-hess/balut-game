# Packed flat memo for exact nine- and ten-turn advice

Try a contiguous open-addressed index for the Bellman memo to avoid separate hash nodes and score-state keys. Reuse the existing reversible 60-bit compact-state encoding, compare full keys on collision, and keep load at or below 50%. Hash slots contain only the key and an index into a separate dense vector of exact wide values. Index zero is vacant, independent of the key. Growth reinserts full keys and preserves value indices. Memo lookup copies the value before recursion, so no reference is retained across growth. Emptying the table resets both index and value count. The state budget still uses committed states plus the existing count of in-flight states, with no change to the Bellman recurrence, addition or comparison.

The new layout is opt-in. Test against the current struct-key unordered-map solver on 24 fresh V1 first-roll positions (12 per horizon) at 250,000 states and a 22 s timeout. Alternate which solver runs first, compare resource status and every returned action and scoring-successor numerator, and run a third build that decodes packed keys as a losslessness check on four roots. This compares the combined change (packed encoding plus flat index), not open addressing in isolation. Wall times are offline with six workers; device latency and peak memory are not measured.

```sh
bash run_nine_ten_flat_value_memo.sh
node nine-ten-flat-value-memo.mjs --frozen
```

## Results

Both builds solved 22/24 and rejected the same two over-cap positions. The 521 exact action numerators, the 1,028 scoring-successor numerators, and all solved memo state counts matched. The four packed-key decode audits passed. Median **paired** speedup on solved positions was 1.068× overall (1.062× at nine turns, 1.080× at ten). Mean across all attempts fell 2.70 → 2.53 s; p95 fell 6.50 → 6.33 s. The separate solved medians were 2.18 → 2.08 s. This is a modest first result and not enough to claim phone-ready response. Keep it research-only; isolate the index benefit against a packed unordered-map control, measure peak memory and repeat on fresh roots before choosing a default.
