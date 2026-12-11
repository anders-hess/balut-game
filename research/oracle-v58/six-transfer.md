# Frozen last-hold policy at six turns

Base 2eb578023a6229efe46315b4ebd6019bde332fd1. Fixed a fresh contiguous block of 128 seeds, 3990000000–3990000127, before evaluation. Follow v1 from an empty card. Include its one-reroll-left decision on the six-turn horizon only when v1 rerolls. One root at most per game. Every eligible root must solve within 100,000 states and 120 seconds, otherwise abort the run. No replacements.

The runner loads both coefficient arrays and margins directly from the published five-turn JSON. It uses the original feature construction, sparse dice probabilities, category maximization, argmax order, numerical tie tolerance and scoring-margin comparison. It does no fitting. The model chooses only a hold. Every selected hold, including v1's, receives optimal final-roll scoring and an optimal five-turn continuation. Thus regret is the difference from the best legal reroll at the observed position. It excludes timing, error in downstream category choices, and repeated use in a game.

All integer root values use denominator 7776^16 (one remaining roll and fifteen padded rolls in the five future turns). Every legal hold is reconstructed by weighted final-roll multisets and checked against the native root numerator. At the first eligible root a second executable separately scores each distinct legal successor card, clears its memo between cards, and verifies a turn-start denominator of 6^75. Enumeration of ordered draws and multiplication by 6 per held die reconstructs every native hold numerator at denominator 6^80. The two checks share the underlying integer dynamic program.

From the repository root:

```sh
bash research/oracle-v58/run_six_transfer.sh > /tmp/six.json
cmp /tmp/six.json research/oracle-v58/six-transfer-results.json
python3 research/oracle-v58/distill-hold-summary.py /tmp/six.json
```

## Held-out results

110 of 128 games qualified; all 110 were solved. The first eligible root was 3990000000. The other 18 games lacked a v1 last reroll at this horizon. Statistics include all 110 decisions. Intervals are nominal two-sided paired t intervals across seeds; conditional position values are exact.

| Policy | Mean regret BP | Mean gain vs v1 (95% interval) | Switches | Wins / losses | Best / worst gain |
|---|---:|---:|---:|---:|---:|
| v1 | 0.016742 | 0 | 0 | — | 0 / 0 |
| Simple, margin 0.10 | 0.020238 | −0.003496 [−0.017093, +0.010101] | 21 | 11 / 10 | +0.273655 / −0.519496 |
| Slot/category, margin 0.05 | 0.005187 | +0.011555 [+0.003906, +0.019203] | 18 | 16 / 2 | +0.273655 / −0.043082 |

Slot/category minus simple: +0.015051 [+0.003049, +0.027053]. Both picked the exact best hold on seed 3990000031, dice 1,6,3,1,6: holding both sixes yields 10.094593 BP vs 9.820938 for v1's lone three. Removing that largest gain leaves +0.009150 BP per remaining root for the slot/category model. Worst slot/category intervention: seed 3990000067, holding a six instead of a five, −0.043082 BP. At the independently checked root both v1 and the slot/category model held the two fours, 0.011482 BP below optimum. The original five-turn entrypoint also reproduced the archived fixture byte for byte.

This supports transfer for a single eligible six-turn hold compared under optimal subsequent play. Exact recommendations take precedence. No adoption, earlier-window evaluation, or whole-game benchmark was performed.
