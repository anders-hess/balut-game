# Exact last-hold contrast distillation

One conditional hold decision on the v1 path, five turns left, one reroll left, v1 chooses ROLL. Enumerate all distinct proper holds (including empty). For each final dice multiset maximize the predicted aftercard value over open categories including legal zero scores, then sum with its exact multiplicity. The integer reference uses the optimal four-turn aftercard value and the same order of operations. Each reference hold numerator was checked against the native solver. Evaluation credits every selected hold with optimal downstream scoring and play, isolating hold selection. The model's own scoring choices are internal to its hold ranking.

Training uses only exact contrasts to the v1 hold. For each root the squared residuals across all holds are averaged, then summed across roots with a 0.01 squared-coefficient penalty. The model is linear in aftercard changes relative to a common root. Maximization over scoring categories makes the fitting objective piecewise smooth; the least-squares fit is a local solution. Inputs use only the known card and legally scored roll. Compared with the earlier paired-hold model this changes both the labels (exact contrasts) and the category rule (maximize aftercard value). The comparison cannot attribute improvement separately to those changes.

The control uses small points divided by 50, change in banked category BP, and change in banked small-point bonus. The extended model adds four coefficients per category: cost of spending a slot, incremental cost of closing the category, change in capped fraction of sum threshold reached (or losing eligibility for a complete category), and that same change when slots remain. Balut contributes banked points directly. Both models use the same exact roll probabilities, training loss and margin grid. Maximum predicted gain must meet the margin, with numerical ties going to v1. No simulated future throws or solved values are predictor inputs.

Fixed blocks: 96 seeds from 3981000000 for fitting (84 eligible), 48 from 3982000000 for margin selection (45 eligible), 128 from 3983000000 for blind assessment (113 eligible). No replacement or disagreement filtering. Choose 0, 0.05 or 0.10 BP by highest exact mean gain on development; first margin breaks ties. Summaries below are only for holdout.

| Policy | Margin | Mean exact regret (BP) | Changes | Improved / harmed | Worst change vs v1 |
|---|---:|---:|---:|---:|---:|
| v1 | — | 0.015706 | 0 | — | — |
| Three-feature control | 0.10 | 0.021800 | 21 | 12 / 9 | −0.302996 |
| Category/slot model | 0.05 | 0.006505 | 17 | 15 / 2 | −0.142808 |

Mean paired gain per eligible root vs v1: +0.009201 BP, nominal root-level 95% t interval [+0.001799,+0.016602]. Against the control: +0.015295 [+0.004428,+0.026161]. The remaining 96 model decisions kept v1. The interval describes sampling across roots; individual conditional reference differences are exact. The worst model change was seed 3983000011. The fixture stores the exact gain and regret numerators, denominator, hold identities and coefficients. Only four turns after the current score are solved here. No six-turn transfer or earlier-window game benchmark was run. Exact recommendations take precedence. A future transfer test would freeze these coefficients and margin on a fresh exact six-turn block before considering earlier play.

Reproduce from the repository root with a C++20 compiler, Node, Python, NumPy and SciPy:

```sh
bash research/oracle-v58/run_exact_hold_distillation.sh > /tmp/distillation.json
cmp /tmp/distillation.json research/oracle-v58/exact-hold-distillation-results.json
python3 research/oracle-v58/distill-hold-summary.py /tmp/distillation.json
```
