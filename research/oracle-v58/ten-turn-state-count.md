# Exact state-budget preflight at ten turns

The slot-count cutoff discards some solvable positions. Instead, count the
actual distinct nonterminal memo keys without evaluating any dice
expectations or action values. Reuse the native shape/advance functions
and enumerate each distinct score available to an open category. The
first-roll solver's `stops` does the same score-edge expansion, with dice
histograms supplying the same distinct scores. Holds do not modify the
scorecard. Each scoring edge removes one slot, so an already seen key
cannot still be active on the current DFS path. The root and terminal cards
are excluded from both the count and the value memo. This closes the whole
memo graph for this build; stopping at cap + 1 certifies that the native
solver cannot finish under that state cap. It does not certify anything
about timeouts, memory failures, action order, or expected Big Points.

Use the compact-reward integer build with two rerolls remaining, 250,000
memo keys, and no search pruning. Recheck coverage if the recurrence
changes; other solver builds are not covered by this benchmark. Run the
count and the real full call on each of 32 disjoint V1 streams. Count
wall time includes subprocess launch. The projected route sums measured
counter time plus the real call on admitted boards. It does not include
the fallback used on rejection; timings are offline on eight workers.

## Results

- All 25 real exact solves admitted with identical memo counts. All 7 native
  state-cap failures rejected. Boundary checks on three solved roots fit
  at the exact count and reject at one state less.
- Counter median 336 ms, p95 829 ms. Median on rejected roots 816 ms.
- The average probe-only time across all 32 was 4.35 s; replaying the
  resource preflight followed by a probe only when admitted projects 3.20 s
  (26.6% lower), preserving exactly the same 25 solves. Among admitted
  requests the projected p95 was still 7.47 s. This is conditionally
  combined from actual separate calls, not measured end-to-end.
- No recommendation changes. Next compare a faster count using the existing
  exact packed state representation, or measure the real combined route
  including next-turn recovery and check portable runtime.

```sh
bash run_ten_turn_state_count.sh
node ten-turn-state-count.mjs --frozen
```
