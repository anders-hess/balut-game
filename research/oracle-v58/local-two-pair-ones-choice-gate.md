# Does an extra route to Choice make the low-pair reroll better?
17 December 2026. Research only. The earlier conditional decomposition suggested a Choice route might explain why releasing ones wins in some midgame states. This frozen policy test checks whether the association survives independent whole games.

## Method
Original rule: with 12–21 turns remaining, one reroll, exactly two ones and two sixes plus a distinct fifth die, one open Full House slot and no scratch, change V1's keep-both action to keep only sixes. The new restricted rule makes this switch only if exact enumeration increases the probability of *selecting a positive Choice score* under the same frozen scoring policy. Count 216 outcomes after releasing the ones versus 6 after keeping both and require dropCount > 36 × keepCount. This is a fixed gate, not a threshold fitted to these games.

Compare unchanged frozen scoring and hold policy, original rule, and restricted rule on 24,576 fresh paired schedules (936401000–936425575). Share the frozen exact seven-turn tail. V1 scores and holds with the same tail on the first 2,048 schedules for a descriptive reference. Exact boundary checks: 3,998 canonical states; 95 matching cold evaluations.

| Variant comparison | Mean final BP/game | Approximate paired 95% |
|---|---:|---:|
| Original vs unchanged | +0.000152 | [−0.000874,+0.001178] |
| Restricted vs unchanged | −0.000233 | [−0.001063,+0.000596] |
| Restricted vs original | −0.000385 | [−0.000989,+0.000218] |

Original switched in 188 games (190 decisions, 0.765% of games). Restricted switched in 154 games (156 decisions, 0.627%); 34 games had at least one blocked switch. Among those, restriction beat original in 10, lost in 12, tied in 12. Worst remaining paired loss: −5.163 BP, not a conditional action estimate. Largest removed gain: +6.261 BP. Both observations are realized-prefix differences and do not prove an individually bad decision.

## Decision
Do not use the Choice gate. It did not improve the prior candidate and did not avoid its largest loss. The original rule's gain did not replicate on this fresh batch, and across both batches (49,152 games) its pooled estimate is +0.000571 [−0.000116,+0.001258], so it remains outside frozen V2. The 2,048-game V1 reference gave +0.281 BP/game for unchanged frozen scoring; the incremental choice to reroll is not what explains that lead. No production changes. Test an independently motivated opening/early-midgame action next rather than tuning this gate to the benchmark.

Run `node research/oracle-v58/local-two-pair-ones-choice-gate.mjs <exact-boundary-batch-binary>` using the previous exact integer configuration.
