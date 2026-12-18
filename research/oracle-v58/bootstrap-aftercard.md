# Two real policy turns before valuing a scoring aftercard

Locked protocol: compare V(aftercard) against the mean of V(board after two more turns of play). Both use identical archived shared weights from paired-card-value-results.json, trained on prior paired differences. The mean is taken over 64 common fair-dice streams for the two scoring choices. The current score is forced; for both subsequent turns the policy uses the existing frozen scorer and v1's actual reroll/stop decisions. It sees only the current scorecard, dice and rolls remaining. Both estimators switch from frozen scoring only if the estimated alternative-minus-frozen difference exceeds +0.05 BP. No refitting, calibration, tuning or peeking at control outcomes.

Use the inherited diverse-panel selector: 256 natural prefix games from 946301000, selection hashes from 946401000, six distinct boards per phase (three zero alternatives and three positive). Score exactly the prespecified pair at the natural stop. Each forecast uses 946501000+128i and is computed before any labels. Confirmation independently uses 24 suffixes from 946601000+128i. Score frozen, alternate and v1 field under identical future streams and frozen continuation to the exact7 endpoint. Current dice are known, intermediate future draws are Monte Carlo, and the bootstrap terminal value is a learned approximation. Only the seven-turn evaluation endpoint is mathematically exact. Equal-depth contrasts permit an aftercard model learned from differences.

Reproduction (from this directory):

~~~sh
bash run_category_competition.sh bootstrap >/tmp/bootstrap.json
cmp /tmp/bootstrap.json bootstrapped-control.json
node category-competition-control.mjs unused bootstrap --plan >/tmp/boot-plan.json
python3 bootstrap-report.py
~~~

Zero-step parity is asserted for both score choices and each simulated aftercard loses exactly two empty slots. The evaluator checks shared/cold integer parity for the first endpoint at every root. Intervals use paired board means and a nominal Student t multiplier. Deliberate coverage of positive and zero routes limits population interpretation.

## Results

The census yielded 730 opening and 1,262 midgame eligible comparisons. On 12 selected boards (6 per phase), bootstrap changed one immediate-estimator recommendation: it retained Fours instead of scratching Balut at prefix 946301192, avoiding an estimated 0.026 BP loss. Bootstrap still proposed scratching Straight rather than scoring the incumbent Balut field at prefix 946301171 (−0.591 BP, largest loss). Both methods made the same favorable midgame Choice → Sixes switch (+0.185 BP).

| Phase | Immediate / bootstrap switches | Bootstrap minus immediate BP/card (nominal 95%) | Bootstrap vs frozen | Bootstrap vs v1 field |
|---|---|---|---:|---:|
| Opening | 3 / 2 | +0.0043 [−0.0068,+0.0155] | −0.0895 | −0.0986 |
| Midgame | 1 / 1 | 0 on all six boards | +0.0308 | +0.0227 |
| All | 4 / 3 | +0.0022 [−0.0026,+0.0069] | −0.0293 [−0.1469,+0.0883] | −0.0379 [−0.1514,+0.0756] |

Overall contrast RMSE rose from 0.349 to 0.386 BP. Bootstrap used 768 paired short streams (3,072 simulated turns across both choices) and confirmation used 288 independent paired streams including the v1 field comparison. Complete run including solver compilation took 105 seconds; census and both forecasts independently replayed in 3.1 seconds and matched the fixture. No evidence of improved scoring or whole-game benefit. Park this two-turn estimator.
