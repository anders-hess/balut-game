# Learn a low-score continuation correction from paired whole-scorecard play

The earlier one-throw opportunity rule did not beat the field model. This
pass instead learns from several turns of matched continuations. A root
has no rolls left and the incumbent chose 0–12 Small Points. The nearest
eligible rival is the highest-v1-BPIV other legal field scoring 0–12 and
within 0.15 BPIV of the incumbent. This rule for presenting one alternative
does not inspect the observed continuation outcome.

Fit ridge regression on differences in two actions' slot counts, last-slot
use, live-target loss, progress toward an outstanding threshold, immediate
score and category, plus four opening/midgame interactions. The target is
the rival's matched continuation advantage **minus** its original v1 BPIV
advantage. At inference add the estimated correction to the original BPIV
difference. With an estimated advantage over 0.075, the model would switch.
The penalty (3) and gate are fixed before fitting. The frozen incumbent is
the existing combined score model with late bridges, not the experimental
exact-eight scoring selector.

There are separate root generators for training and held-out control, one
root per simulated game. Train on 48 roots (24 each opening and midgame),
48 paired paths per root. Evaluate on 32 disjoint roots (16 each), using
80 paired paths per root from an independent seed range. Both arms share
the same frozen incumbent after the forced score and the same exact
seven-turn terminal value. Integer terminal values are exact; the
upstream fitted expectations are estimates. Compare margin error and
what the gated strategy would choose on the held-out panel. The sample
is enriched for eligible low scores, so any improvement would still
need a frozen head-to-head over new whole games.

```sh
node research/oracle-v58/local-low-score-residual.mjs /path/to/integer-batch
```

## Held-out results

The generator inspected 49 training and 32 control games. The continuation
runs used 9,352 canonical worker-local endpoints and 64 matching independent
cold checks. The trained coefficients and per-root estimates are in JSON.

| Phase | RMSE v1 BPIV → model | Switches (positive / negative) | Expected BP per tested root (approx. 95% interval) |
|---|---:|---:|---:|
| Opening | 0.29529 → 0.33460 | 8 (4 / 4) | −0.01884 [−0.13760, +0.09992] |
| Midgame | 0.23679 → 0.22358 | 3 (1 / 2) | −0.00585 [−0.03321, +0.02151] |
| Both | 0.26764 → 0.28456 | 11 (5 / 6) | −0.01234 [−0.07233, +0.04765] |

The decision metric counts non-switches as zero. RMSE compares predictions
to independent but still finite-sample matched means; it is not error against
an exact whole-game value. The worst held-out nomination was Fives 10 →
Balut 0 with 25 turns left: predicted +0.18134, measured −0.60108
[−0.95726, −0.24490] on the 80 paired paths (board-level, nominal interval).
The positive midgame calibration change did not translate into better
recommendations. No full-game test is justified for this frozen candidate,
and no policy or app change is made. Future work should test a different,
more structured continuation model or isolate heuristic disagreements with
larger expected margins, not select a new threshold on these results.
