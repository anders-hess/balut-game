# Prefetch exact impact for likely next scorecards

Start at the first roll one turn before the target horizon. Enumerate the exact terminal-score distribution under V1 through the rest of the current turn. Without seeing later rolls, pick at most two successor scorecards by descending exact probability, and prepare each full exact action-impact table in sequence. Count a hit only when the actual scored card matches and both native computation and JS table preparation completed before the deadline. The actual continuation is recovered separately after prediction. Other player choices may lower coverage; a mismatched scorecard must never receive the predicted board's values. No score, dice or live app behavior is changed.

Use 32 fresh V1 streams, 16 per next-turn horizon (nine and ten). The budget is 6 s for measured enumeration and native/JS preparation, with smaller windows replayed from observed completion times. Timing uses six offline workers and is not from a real game UI. The ceilings assume no resource constraints or costs. Weighted coverage uses each selected successor's exact chance of occurring; realized hits are the paired replay with one continuation per board and can vary around that weighted rate. On selected realized hits, compare every first-roll action with a separate cold native call. On misses with a completed plan, verify a stale-card rejection.

Reproduce with `bash run_scored_successor_prefetch.sh`; verify frozen measurements with `node scored-successor-prefetch.mjs --frozen`.

## Results

39 of 55 attempts finished exactly, 16 timed out. The 198 independently cold-checked action numerators matched. Solving two candidates improved coverage at nine turns substantially more than at ten:

| Next horizon | Top-one ceiling | Top-two ceiling | Ready from up to two, 2.5 s | 5 s | 6 s | Realized hits at 6 s |
|---:|---:|---:|---:|---:|---:|---:|
| 9 | 50.2% | 70.7% | 31.3% | 58.4% | 65.9% | 9/16 |
| 10 | 38.9% | 57.9% | 1.8% | 18.2% | 25.1% | 5/16 |

At six seconds the first candidate alone covered 50.2% at nine and 21.8% at ten. This supports working one turn ahead as a prototype strategy at nine, but not a promise of immediate exact advice. This test assumes V1 play on the preceding turn and a full available compute window. Next compare against preparing after actual scoring on fresh streams and consider conditioning candidate selection on the last hold. Keep all current app behavior unchanged.
