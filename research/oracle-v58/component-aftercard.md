# Learning the parts of final Big Points

Hypothesis fixed before control: an aftercard with a mathematically settled category has zero future gain in that category. Other categories and the small-score bonus can still gain or lose from displacement. Use the existing features and regularization (ridge 0.25, uniform board weights) for both models. Include the same booked Big Points offset. The direct model learns final total minus booked total. The component model uses one residual per category and one for the small-score bonus; the four sum-field predictions and two filled-field predictions are aggregated after fitting. Balut's booked successes are retained. Both models choose the prespecified alternative only above +0.05 BP.

For each component, multiply the entire aftercard feature vector including intercept by a live-category indicator **before differencing the two boards**. A secured or arithmetically impossible sum threshold, a scratched or complete filled category, or a closed Balut row forces its remaining prediction to exactly zero. Each live component can still depend on the entire card. The small-score bonus residual stays live. These restrictions break the linear equivalence of summing unconstrained ridge fits. Continuous predictions on live components are unconstrained.

Take the 72 independent archived training contrasts but regenerate labels with 24 fresh paired streams per board from 946801000+128i, playing frozen v2 to the actual final score in both arms. All components are observed on the same trajectories. Verify that they sum to official final Big Points and that settled categories retain their booked value on every trajectory. Fit total and components to the identical rewards, seeds and root weights. Training thus targets frozen play through the last seven, while independent evaluation uses optimal exact seven; this policy mismatch applies to both fits.

256 natural control prefixes from 946701000, six distinct cards per phase selected with the archived deterministic diversity sampler, three zero routes and three positive ones in each. Build both fits and lock every choice before evaluating. Measure candidate, frozen field, and v1 field using 24 common independent suffixes per root from 946901000+128i. The current action is a known-dice stop, intermediate continuation is sampled, and the seven-turn pre-roll value is exact. Confidence intervals use independent card means; the estimand is per selected local choice.

~~~sh
bash run_category_competition.sh components >/tmp/component.json
cmp /tmp/component.json component-control.json
python3 component-report.py
~~~

## Results

The 256 prefix games supplied 694 opening and 1,228 midgame eligible comparisons. Six positive and six zero alternatives were sampled. All 12 independent alternative-minus-frozen control means were negative. Per-card estimates remain noisy.

| Phase | Direct / component switches | Component BP vs frozen, nominal 95% | Component minus direct, nominal 95% |
|---|---|---|---|
| Opening | 2 / 1 | −0.0476 [−0.1700,+0.0748] | +0.0379 [−0.0596,+0.1355] |
| Midgame | 2 / 3 | −0.2469 [−0.7199,+0.2260] | −0.0209 [−0.0747,+0.0328] |
| Combined | 4 / 4 | −0.1473 [−0.3574,+0.0628] | +0.0085 [−0.0410,+0.0580] |

Contrast RMSE fell from 1.3774 to 0.5400 BP. The component model avoided scratching Straight on opening prefix 946701174 (estimated loss 0.228 BP), but added a Balut scratch on midgame prefix 946701197 (loss 0.125 BP). Both chose Choice over Full House on 946701086, losing 1.150 BP. Component versus v1 field: −0.1072 BP/card [−0.3246,+0.1101]. Four negative switches and no credible decision advantage: park this fit.

1,728 paired training streams and 288 independent paired evaluation streams; 110 seconds including compilation. A separate run reproduced all component labels, coefficients and recommendations exactly. Canonical control scorecards were disjoint from archived fit cards. This pilot cannot measure whole-game performance.
