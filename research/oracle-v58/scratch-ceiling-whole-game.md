# Whole-game evaluation of the guarded scratch model

A fixed predeclared candidate derived from the previous scratch-ceiling pilot. Use the archived shared continuation-value model, its flexibility feature and 0.6 times the exact reachable ceiling for Full House and Straight. Permit changes only after the final roll of an opening or midgame turn, only when frozen v2 and v1 agree and the proposed action has at least 0.05 BP advantage. This preserves the established v2 scoring changes. The test only allows scratch vs scratch or scratch vs positive; two positive scores cannot be swapped. If a positive score exists, apply the prior 0.25 BPIV proximity filter before evaluating all relevant scoring actions.

Compare four arms on 1,024 held-out complete game trajectories: unchanged frozen v2 and the guarded model applied in opening only, midgame only and both. Dice streams are paired and deduplicated at the boundary. All four policies use the same exact expectation for the remaining seven turns. Where no action differs all four outcomes tie exactly. Eligibility is counted on the reference path; frequency and final BP effects include diverging states after a switch. This is a fixed policy benchmark against the stronger existing candidate, not an assertion that the heuristic is mathematically optimal or ready for the app. No live change.

```sh
bash run_scratch_ceiling_whole_game.sh >/tmp/scratch-whole-game.json
```

## Results

| Candidate window | Mean BP/game vs frozen v2 | Paired nominal 95% interval | Affected games | Changes |
|---|---:|---|---:|---:|
| Opening | +0.0187 | [−0.0577,+0.0952] | 494 | 604 |
| Midgame | −0.0202 | [−0.0887,+0.0483] | 715 | 1,270 |
| Both | −0.0459 | [−0.1438,+0.0520] | 855 | 1,815 |

There were 2,374 and 3,610 eligible stops on the opening and midgame reference paths, respectively. All 2,329 worker-deduplicated endpoints were evaluated with the same exact tail. The combined policy won 403 pairs and lost 441, with 180 ties. The worst paired gap, −7.192 BP, occurred at seed 942401837 after three Fours-to-Balut scratch switches; the gap is for the whole paired trajectory, not attribution to a single switch. The small pilot had understated how often this policy would override frozen v2. No arm met an improvement criterion and none is adopted. The result should redirect work toward fixing the value of scarce scratch destinations such as Balut, rather than broadening this override.
