# Does spare capacity in the stop field identify good switches?

Fixed rule: at a disagreement from the archived shared aftercard predictor, accept a proposed immediate score only when its field has at least two empty slots before entry. Spending a slot there preserves another future scoring opportunity. Abstain on the last slot, leaving an incumbent stop, or changing one hold to another. This hypothesis uses neither a die pattern nor a field name. No fit, discovery labels, updated margin, or prior control paths.

Census: simulate 1,024 consecutive natural frozen-policy games from 945401000 through both target windows (27–22 and 21–12 remaining). Enumerate all reached one-roll-left decisions, then the archived scope (v1 stops or releases exactly one die). Count disagreements in each of the four action/capacity strata within phase. No-op elsewhere. Lock up to three games per nonempty cell by seeded hash, without reusing a game; fill rare cells first. Store every selected board, action pair, hash and census count before measuring. Sampling is over positions, with a distinct-game constraint, so weighted estimates are approximate.

Control: 24 fresh ordinary paired suffixes per selected card from 945501000+128i. Recheck both locked actions; evaluate every nominee including abstentions. Integrate current die faces exactly, score with the archived frozen v2 continuation, and solve the common seven-turn endpoint exactly. Intermediate play is sampled. The primary estimand is the sum of cell mean gated gains times cell incidence per observed one-roll decision, including all no-ops. Report the unrestricted archived nominee on the identical panel and a paired gate-minus-nominee difference. Phase intervals are descriptive Welch t intervals combining squared cell weights times variance of independent card means divided by card count. They condition on observed census counts; with three cards per cell precision is limited. Multiple turns from natural games enter the census, but only one counterfactual choice per sampled game is measured.

~~~sh
node route-transfer.mjs plan > /tmp/route-plan.json
cmp /tmp/route-plan.json route-transfer-plan.json
bash run_route_transfer.sh /tmp/route-plan.json > /tmp/route-control.jsonl
cmp /tmp/route-control.jsonl route-transfer-results.jsonl
python3 route-transfer-report.py
~~~

## Results

| Phase | Observed / eligible / disagreements | Gate accepts | Weighted gate BP/observed decision (nominal 95%) | Gate minus always taking nominee |
|---|---|---|---|---|
| Opening | 5789 / 2750 / 41 | 11 | −0.00005 [−0.00183,+0.00173] | +0.00015 [−0.00123,+0.00152] |
| Midgame | 9703 / 4490 / 334 | 79 | +0.00120 [−0.00236,+0.00477] | −0.00057 [−0.00297,+0.00184] |

All 23 distinct locked games were measured (11 opening, 12 midgame, 552 paired streams). The gate accepted six sampled switches: five positive control estimates, one opening loss of −0.427 BP (945401441). It abstained on 17, including seven positive control estimates. All six last-slot stop nominees had negative estimates; all three midgame hold-to-hold nominees had positive estimates and were rejected. These small-cell patterns are exploratory. Neither phase established that the gate beats the incumbent or the always-nominate policy. No promotion. The selection plan reproduced byte-identically.
