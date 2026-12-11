# Direct scorecard value at two fixed midgame horizons

A deterministic candidate scores the change to the card after entering dice into each legal positive category. We fit it against paired downstream expected-value labels rather than spend more runtime on another veto panel. Rerolls, stops and scratches are unchanged.

- Freeze 64 training roots (4258861000–1063) and 64 test roots (4258862000–2063), split evenly between V1 stop decisions at 18 and 15 turns left (even/odd index). All roots enter the evaluation; if V1 scores zero or there is no other positive option, the models retain V1. The two horizons are paired against the same policies within each root, not against one another.
- The existing scorecard features cover earned Big Points, distance from Small Point bonus levels, remaining and filled slots, and gaps to category thresholds. Add seven simple probability features and their fixed horizon interactions. For sum categories, enumerate the 7,776 outcomes of a single fair five-die throw, then convolve that score distribution over the remaining category slots to estimate threshold reach under this toy policy. For all-positive categories use the first-roll success probability to the power of open slots, or zero if already scratched; for Balut use the expected count of first-roll successes. These are exact features for a toy fixed-slot model, **not** odds under optimal play, and are only inputs.
- Fit the same ridge engine used by prior afterstate work (lambda 0.08), comparing all eligible category afterstates to the V1 afterstate in each training root. Give both phases equal total weight and split each root's weight among its challengers. Select the highest predicted improvement, preferring V1 on a tie, only if at least +0.10 expected Big Points better than V1. No fits, margin selection, or tie changes on test data.
- For labels, run V1 from the forced score to the start of the final seven turns, then solve that endpoint exactly. The streams are shared across choices at a given root but distinct across groups: eight pairs per training comparison starting at 4237901000+32i; 12 evaluation pairs starting at 4237911000+32i. For the frozen pooled16 control, use separate 4237921000+32i proposal streams and the unchanged +0.25 gate/exact-four continuation. Both competitors use the same legal choices and same evaluation labels. Toggle and regret counts describe estimates under the fixed continuation, not oracle-certified midgame decisions.
- Intervals are nominal paired t intervals across whole roots including no-ops. This one-turn intervention is not a test of the whole policy, nor mathematical optimality before the seven-turn endpoint. Every endpoint must verify exact integer status; eligible first roots of each shard have a cold replay of the first label batch.

## Reproduce

```sh
bash run_direct_midgame_afterstate.sh train > train.jsonl
node direct-midgame-afterstate-summary.mjs train train.jsonl > frozen.json
bash run_direct_midgame_afterstate.sh test > test.jsonl
node direct-midgame-afterstate-summary.mjs eval frozen.json test.jsonl comparisons.jsonl
```

## Locked test results

Expected final Big Points per start, including non-eligible starts and abstentions. Brackets are nominal paired 95% intervals.

| Turns left | Direct vs V1 | Frozen pooled16 vs V1 | Direct vs pooled16 |
|---|---:|---:|---:|
| 18 (32 starts) | +0.100 [−0.019, +0.219] | +0.075 [−0.047, +0.197] | +0.025 [−0.023, +0.074] |
| 15 (32 starts) | −0.032 [−0.099, +0.035] | −0.002 [−0.052, +0.048] | −0.030 [−0.079, +0.019] |
| Balanced (64 starts) | +0.034 [−0.034, +0.103] | +0.036 [−0.029, +0.101] | −0.002 [−0.037, +0.032] |

The model changed 12 recommendations on 57 eligible starts; six gains and six losses vs V1. Pooled16 changed nine (five gains, four losses). Direct vs pooled16: three wins, four losses, 57 ties. The opposing horizon estimates are a reason not to deploy a broad rule, not proof of true phase-specific effects. Freeze this model; if testing it further, pre-register a larger untouched 18-turn cohort with no refitting and keep a separate 15-turn check. This compact first fit (121 paired rows from 59 distinct eligible training roots, many features) is noisy, and exact endpoint values do not remove midgame sampling uncertainty.

Verified 1,440 training and 2,064 evaluation endpoint values, plus 180 cold checks; no estimated fallback. First two train and test roots replay byte-identically; fitting and summary/comparison generation are deterministic on these inputs. Reserve wall times including compile and simultaneous load: 74 seconds training data, 87 seconds evaluation data. These are offline costs, not Web or phone timings. The fitted scorer itself runs no continuations when used to choose a category.

Raw test SHA-256: `3ee69fbad11edbbca981f0a9f07d12ca40eac43e894753283d3747edf778bfc5`. Raw train SHA is in the frozen model. Raw features/labels can be regenerated from fixed code and seeds; per-root policy comparisons and frozen coefficients are checked in. No runtime app changes and no model adopted.
