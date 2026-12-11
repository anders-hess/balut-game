# Does mixed-horizon exact training transfer to eight turns?

One last hold conditional on v1 choosing ROLL. Primary test: a single frozen mixed fit vs the published five-turn fit, v1, and an equally large eight-turn-only fit on the same fresh eight-turn roots. No model or margin selection. The published 31 features already describe open slots and threshold progress, so no horizon indicator was added.

* Five-turn training: reproduce seeds 3981000000–3981000095. Require that refitting the regenerated 84 eligible roots reproduces every archived coefficient exactly.
* Shared eight-turn training: all eligible roots from 4110000000–4110000063.
* Size control: replace the 84 five-turn roots with the first 84 eligible eight-turn roots in seed order from a fixed 112-game candidate block starting at 4110200000. Selection uses only v1 eligibility. Keep the shared training block identical.
* Blind eight-turn evaluation: all eligible roots from 4110100000–4110100063. Write the fits before generating the blind data. Neither earlier nor current holdouts contribute to fitting.

Within each training group average squared errors of predicted vs exact hold contrasts to the v1 hold, first across legal holds in a root, then across roots. Give each group half the training weight and preserve total root weight equal to training sample size in both fits. Use the original ridge penalty, initialization, local least-squares solver, feature scaling, first argmax tie order and +0.05 BP switch margin. Same model dimension and fit budget in both new fits. This tests replacing one source of training positions; a single realized training block cannot establish a general advantage for a training distribution.

For each eligible root enumerate every legal proper hold and integrate every final roll. Reference scoring maximizes the exact succeeding card value after seeing the dice. Five-turn training has four optimal future turns, with hold denominator 7776^13. Eight-turn labels use seven optimal future turns, denominator 7776^22. The aftercard comparisons and dice weights are exact; learned weights only rank holds. Cold recomputation and ordered-draw checks on the first eligible eight-turn root of each block must match every hold numerator. No unsolved fallback. Unchanged decisions remain in the denominator. Paired intervals are nominal two-sided 95% t intervals across eligible test seeds, conditional on the frozen fits.

Run from the repo root (C++20, Node, Python with NumPy/SciPy):

```sh
bash research/oracle-v58/run_mixed_horizons.sh > /tmp/mixed.json
cmp /tmp/mixed.json research/oracle-v58/mixed-horizons-results.json
```

## Blind results

Regenerated 84/96 five-turn training roots, with exact coefficient replay. The common eight-turn training block contributed 53/64. Of 96 eligible candidates in the 112-game replacement block, the predetermined first 84 finished at seed 4110200098. Each new fit used 137 roots. All 56 eligible blind decisions out of 64 games were solved for every legal hold. Eight games had no eligible decision; no unresolved labels or contrasts.

| Policy | Mean regret BP | Mean gain vs v1 (95% interval) | Switches | Better / worse | Best / worst actual switch BP |
|---|---:|---:|---:|---:|---:|
| v1 | 0.016876 | 0 | 0 | — | — |
| Frozen five-turn | 0.009911 | +0.006965 [+0.000895,+0.013035] | 6 | 6 / 0 | +0.119672 / +0.020803 |
| Mixed | 0.013640 | +0.003236 [−0.004013,+0.010486] | 8 | 6 / 2 | +0.119672 / −0.118927 |
| Matched eight-only | 0.014818 | +0.002058 [−0.008903,+0.013019] | 8 | 5 / 3 | +0.246332 / −0.118927 |

Mixed minus frozen was −0.003729 BP per eligible root [−0.009431,+0.001974]. They chose identical holds on 53 roots. Mixed gained 0.016431 on seed 4110100018, lost 0.118927 on 4110100039 (held 2,4,5,6 instead of 5,5,6), and lost 0.106316 on 4110100060 (added a two to the frozen fit's 4,5,6). Those three differences explain the entire comparison. Mixed minus matched eight-only was +0.001178 [−0.009766,+0.012122]. This cohort provides no reliable advantage for mixed training over either fit. Park this setup without tuning on these cards. The result concerns one hold conditional on v1 rerolling and optimal subsequent scoring and play. Exact recommendations take precedence.
