# Midgame hold: retain sixes, release the pair of ones
Independent full-game policy test, 16 Dec 2026. Research only; production and draft PR unchanged. The earlier conditional screen was used to motivate this frozen rule, not to measure its full-game gain.

## Intervention and measurement
With 12–21 turns remaining, one reroll, exactly two ones and two sixes plus a distinct fifth die, one still-open Full House slot and no scratched Full House, switch V1's hold of both pairs to a hold of only the sixes. All other scores, holds, and stops follow the unchanged joint scoring policy and the same exact final seven turns. The new hold has 20/216 immediate Full House outcomes and 1/216 Balut outcomes; both pairs have 2/6 and 0/6 respectively. These are exact odds, not whole-game gains.

Measured 24,576 independent paired fair-roll schedules, seeds 936101000–936125575. Up to the shared exact-seven boundary, both arms use the same per-turn, per-die random inputs. The first 2,048 preselected seeds also run the V1 pre-tail policy with the same exact tail. Identical policies until the first switch guarantee zero difference for unaffected games; assertions verify eligibility, occurrence, and sample counts. The 4,026 canonical boundary evaluations used denominator 7776^21 with 94 matching cold checks. Intervals below are approximate paired 95% normal intervals, not simultaneous or proof of policy optimality.

## Results
| Comparison | Paired games | Mean final BP delta | Approx. 95% interval |
|---|---:|---:|---:|
| Candidate vs frozen joint policy | 24,576 | +0.000990 | [+0.000075, +0.001905] |
| Candidate vs frozen, affected games only | 193 | +0.12608 | [+0.01059, +0.24157] |
| Candidate vs V1 with exact tail | 2,048 | +0.26868 | [+0.20972, +0.32764] |
| Frozen vs same V1 | 2,048 | +0.26676 | [+0.20784, +0.32567] |

193 games changed (0.785%, about 1/127), with 195 switches and no opening decisions changed. Of affected paired schedules, 89 improved, 47 worsened, and 57 had equal exact boundary value. Largest loss −3.603 BP and largest gain +2.797 BP; these are paired realized-prefix outcomes, not conditional action values on those cards. Worst three seeds: 936112969 (−3.603), 936105759 (−2.635), 936109173 (−2.620). Notably the largest loss came with the last Sixes slot still open but unable to reach its threshold. That single case is not enough to install a gate.

## Decision
The full-game result is positive but narrow, tiny, and not replicated independently at the policy level. Leave out of frozen V2 and live app for now. Replay the adverse roots with exact last-roll enumeration and fresh suffix streams before interpreting their downside. If replication conflicts with this run, use scorecard reachability and remaining field value to design a fresh test, not the same point estimate as a gate.

Run `node research/oracle-v58/local-two-pair-ones-fullgame.mjs <exact-boundary-batch-binary>` using the integer exact-tail configuration in the natural cohort report.
