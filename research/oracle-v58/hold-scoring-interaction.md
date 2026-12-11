# Does the final scorer change the value of a frozen hold override?

Offline paired factorial diagnostic, base f8f737ba90cb4e3e37b512b6a34d992a9e6c2017. Fixed 128 fresh seeds 4258771000–4258771127 before measurement, in four contiguous shards of 32. Play the same v1 prefix from an empty card. At eight turns left and one reroll remaining, eligibility and stop timing are determined solely by v1. Compare its hold with the archived 31-feature five-turn fit, original tie order and +0.05 BP gate. No fitting. The runner checks the frozen decisions against 54 archived roots.

For each switched root, use one shared batch of distinct legal scored successor cards reachable from either hold. For each final dice multiset evaluate both v1's category and the category maximizing exact before-roll seven-turn value. Take the maximum after observing the final dice. Integrate each scorer for each hold using the exact roll multiplicities. All four cells use denominator 7776^22. At the first switched root of each shard the runner checks cold successor values and separately enumerates all ordered draws for both holds and both scorers. Cold and shared modes use the same underlying integer tail engine.

The paired interaction is the model's hold gain under optimal scoring minus its hold gain under v1 scoring. Positive means optimal scoring makes a hold override more valuable. Identical holds and ineligible starts contribute exactly zero to both hold gains and their interaction. The absolute scoring improvement under the v1 hold is evaluated only on switched roots. Current hold choices are frozen for this diagnostic; seven subsequent turns are optimal throughout. A known exact optimum takes precedence in actual recommendations.

Reproduce from the repository root:

```sh
bash research/oracle-v58/run_hold_scoring_interaction.sh > /tmp/interaction.jsonl
cmp /tmp/interaction.jsonl research/oracle-v58/hold-scoring-interaction-results.jsonl
python3 research/oracle-v58/hold-scoring-interaction-summary.py /tmp/interaction.jsonl
```

The fixture stores four integer numerators per switch, with rows for v1/model hold and columns for v1/optimal scoring. Confidence intervals use nominal paired t intervals across starting seeds. Conditional position values are exact; sampling uncertainty concerns the frequency and sizes of differences on new games.

## Results

All 128 starts accounted for; 110 eligible, 26 changed, 84 eligible unchanged, 18 ineligible. All switched contrasts solved. First cold/ordered checks in shards were seeds 4258771001, 4258771036, 4258771064 and 4258771097. A full independent run reproduced the fixture byte for byte.

| Contrast | Mean BP/start, nominal 95% interval | Mean BP/eligible, nominal 95% interval | Positive / negative switches | Best / worst BP |
|---|---:|---:|---:|---:|
| Hold gain with v1 scoring | +0.00046 [−0.00387,+0.00479] | +0.00053 [−0.00451,+0.00558] | 15 / 11 | +0.10286 / −0.15171 |
| Hold gain with optimal scoring | +0.00509 [+0.00003,+0.01014] | +0.00592 [+0.00004,+0.01180] | 17 / 9 | +0.17296 / −0.12120 |
| Paired interaction | +0.00463 [+0.00183,+0.00743] | +0.00539 [+0.00215,+0.00863] | 21 / 4 (1 tie) | +0.11475 / −0.03121 |

On switched roots alone the interaction averaged +0.02280 BP [+0.01088,+0.03471]. Optimal scoring with the v1 hold fixed gained +0.02509 BP [+0.01654,+0.03363] on these same 26 roots (24 improvements, 2 ties). That is a level change and cannot be added to the interaction as a per-start effect. Seed 4258771001 had the strongest interaction; the hold gain rose from +0.05820 to +0.17296. At 4258771111 the candidate hold remained worse under either scorer.

This direct within-position comparison supports scoring policy as one contributor to the difference in hold performance. It cannot quantify how much of a difference between earlier independent cohorts was sampling variation. The frozen hold model remains parked with the operational v1 scorer. A separate next experiment could isolate scoring itself with holds fixed and test a category selector against exact successor values on fresh, unselected positions. No midgame or repeated-intervention performance was measured.
