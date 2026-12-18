# A centered next-hand control variate for paired last-roll comparisons

Lock two natural model/incumbent disagreements in each phase before simulation. The inherited selector samples 512 games from 945001000, stratifies by phase and forced scoring route, orders by route frequency and seeded hash, and uses distinct games. Use its first two selected cards per phase. This economical mechanics test deliberately conditions on disagreements. Keep the published shared aftercard model's single challenger and the incumbent; do not maximize noisy rollout values.

For each root, Y is the paired challenger-minus-incumbent final BP contrast from one common stream, exactly integrating the current throw before the Monte Carlo continuation. At the following turn's initial five-die hand H, construct P(H) using the same current successor probabilities but forcing an immediate frozen score of H and applying the archived cheap aftercard predictor. This hypothetical immediate score affects only the proxy. Calculate M by summing P over all 252 sorted hands with exact ordered multiplicities divided by 7776. With coefficient fixed at one, use Y − P(H) + M. Under the fair-dice model E[P(H) | root] = M, so the adjusted contrast has the same expectation as ordinary pairing, regardless of prediction quality or dependence between Y and P. Numerical proxy values use floating point. The variance difference is Var(P) − 2 Cov(Y,P); the sign is empirical.

The two estimators use the very same 24 paired decision streams per card from 945101000+128i. Both retain frozen v2 continuation and optimal exact last seven. Each switches iff its estimated contrast is positive. A fresh 48-stream ordinary paired panel from 945201000+128i values every locked alternative, including abstentions. Report average within-root variances to avoid confounding with between-card differences; variance of a 24-stream mean is the corresponding path variance divided by 24 under independent streams. Equal rollout and solver work, with extra cheap proxy evaluations for the adjusted method. No fitted coefficient, split search, optional stopping, or use of control outcomes in recommending switches.

~~~sh
bash run_paired_cv.sh > /tmp/cv.json
cmp /tmp/cv.json paired-cv-results.json
node paired-cv.mjs --check-proxy
python3 paired-cv-report.py
~~~

## Independent results

| Phase (two cards each) | Mean ordinary / adjusted estimate (BP) | Mean ordinary / adjusted path variance (BP²) | Switched, both methods | Independent net BP per selected card, both methods |
|---|---:|---:|---:|---:|
| Opening | +0.2406 / +0.2363 | 0.59359 / 0.59403 | 2/2 | +0.1663 |
| Midgame | −0.0373 / −0.0281 | 0.14283 / 0.16779 | 1/2 | +0.0708 |

Variance increased by 0.07% in opening and 17.47% in midgame. Only one of four cards saw a variance decrease. The adjustment caused zero recommendation changes relative to ordinary pairing. On the independent control, the three recommended switches had positive point estimates (+0.234, +0.099, +0.142); two nominal card-level intervals excluded zero. The rejected midgame switch measured −0.147 [−0.345,+0.052]. These four selected cards do not establish a phase-wide gain. Run the report for per-card uncertainty. No adoption.

Total 96 paired decision streams, shared between estimators, and 192 control streams. The complete run including compilation took 177 seconds. Separate ordered enumeration of all 7776 next hands reproduced each proxy expectation to within 1e-14 BP. Current roll and seven-turn boundary values are exact; measured recommendation gains include Monte Carlo uncertainty between them.
