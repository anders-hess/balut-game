# Packed Bellman memo replication: isolate encoding, index and memory

On 36 fresh V1 first-roll roots (18 each at nine and ten remaining), compare three otherwise identical exact builds: the original unordered map with full state keys, an unordered map with packed 60-bit keys, and a flat index using the same packed keys and dense exact values. Rotate through all six run orders within each horizon and run the three probes sequentially for each root (up to six roots in parallel). Require parity of both resource verdict and all exact action/score-successor numerators. A state cap is not a successful solve. Use Linux process peak resident set size (RSS), including solver startup and allocator overhead, not just memo payload. This is native offline data, not browser, WASM or mobile memory.

All builds use a 250,000-state cap; the 24 s watchdog is not a production latency target. Compare median paired ratios only on solved roots; mean latency and p95 include all attempts. Memory usage and elapsed times may depend on allocator, competing work and load. Reproduce with `bash run_nine_ten_memo_replication.sh`; check frozen data with `node nine-ten-memo-replication.mjs --frozen`.

## Results

All three variants solved 30 of 36 and hit the same six state caps. All 769 action numerators and 1,521 scoring-successor numerators matched. Relative to the struct-key baseline, packed hashing alone was **1.044×** faster at the paired solved median and the complete flat layout **1.083×** faster. Compared directly with packed hashing, the flat layout was **1.046×** at nine turns and **1.000×** at ten. The flat build's mean across all attempts was 2.81 s vs 3.06 s for struct keys; p95 was 6.10 s vs 6.33 s.

Measured peak RSS medians were identical (31,216 KiB); p95 was 31,916 KiB for both struct and flat and 31,712 KiB for packed hashing. Many light roots show the exact same high-water reading across variants. Because the measurement covers the native subprocess, including allocator/startup and potential inherited high-water floor, do not infer equal memo payload or mobile memory from this. A separate clean-launch or post-exec high-water measurement is needed for memory-sensitive choices.

The overall speedup replicated, but most of the additional flat-index benefit is in the nine-turn sample. Neither layout resolves the callback latency issue on its own. Leave the solver default and live app unchanged; next focus on reducing actual Bellman computation or safely moving it before the dice roll.
