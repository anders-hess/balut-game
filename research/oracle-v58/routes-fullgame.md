# Whole-game replication of the last-roll challenger

Freeze base 45a0eb1f5f5e66fd2aedb94ec5d09042d308d0d2, 1,024 consecutive new starts (943301000–943302023), four arms in order: frozen v2, opening only, midgame only, both. Each game supplies one indexed physical dice stream shared by all arms. The primary contrast is both minus frozen v2; phase contrasts are secondary. No subgroup filter, margin fitting or screening on this cohort.

The challenger calls the previous experiment's price function directly. When v1 stops or releases one die with one roll left, rank stopping with frozen scoring and each distinct four-die hold using the unchanged shared aftercard regression and frozen tie break. All six faces are equally weighted in the forecast. Enable this at every eligible decision at 27–22 remaining (opening) or 21–12 (midgame), as in the prior census. Each arm reaches its own boards. The actual reroll uses that game's physical innovations. The remaining policy uses the archived frozen v2 scorer and v1 hold/stop. At seven turns remaining integrate the optimal expected final total Big Points exactly. Paired differences subtract integer numerators before division by 7776^21. Only the tail is an exact game value; prefix randomness remains. Game-level 95% paired t intervals are nominal, without adjustment for multiple comparisons.

## Reproduce

From this directory, with Node, Python and a C++20 compiler:

~~~sh
set -o pipefail
bash run_routes_fullgame.sh | gzip -n > /tmp/routes-fullgame.gz
cmp /tmp/routes-fullgame.gz routes-fullgame-results.jsonl.gz
python3 routes-fullgame-report.py /tmp/routes-fullgame.gz
~~~

Optional arguments to the shell runner are zero-based offset and game count. The runner checks exact denominator, cold parity on the first boundary card of every 16-game batch, and identical boundary cards for arms without interventions. The fixture contains every game, all four integer value numerators, and per-arm eligible and changed decision counts by phase.

## Results over all 1,024 games

| Arm vs frozen v2 | Games intervened | Changed / eligible decisions | Mean BP (95% CI) | Better / tied / worse | Worst BP |
|---|---:|---:|---|---|---:|
| Opening | 49 | 51/2758 | +0.0031 [−0.0161,+0.0222] | 25/983/16 | −4.0956 |
| Midgame | 266 | 328/4474 | −0.0220 [−0.0583,+0.0143] | 112/822/90 | −6.3122 |
| Both | 305 | 378/7231 | −0.0221 [−0.0625,+0.0183] | 131/788/105 | −6.3122 |

The combined arm changed 51 opening and 327 midgame decisions. Adding midgame to opening gave −0.0252 [−0.0616,+0.0112]; adding opening to midgame gave −0.0001 [−0.0175,+0.0173]. The largest negative combined difference occurred on seed 943301096. Interventions sometimes reconverge at the endpoint. The two-game independent replay matched all four numerators and counts byte for byte; the old census and eight archived choices also reproduced.

No arm warrants adoption. Park this predictor for action ranking. A different next experiment would estimate only the difference between two prespecified actions by paired counterfactual continuation, allocate additional independent paths to resolve ambiguous differences under a fixed total budget, and retain v1 when unresolved. Lock that procedure before a fresh whole-game benchmark.
