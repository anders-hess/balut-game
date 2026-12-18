# Local support for a scoring alternative

Compare paired aftercards with archived pairs in the same phase, matching both field names and positive/zero status. A reversed field pair reverses both aftercard order and the signed BP label. Distance averages the two aligned aftercard distances, each the mean absolute difference in normalized per-category slot count, threshold slack, reachability flag and sorted slot contents. Add absolute difference in turns remaining divided by 28. Raw slot contents use −1 for empty, so a scratch differs from an unused slot. Distance design fixed by scorecard semantics. The rule recommends a change only if every one of k neighbors within radius has estimated advantage above the BP margin. Neighbor agreement is a filter on noisy labels, not a statistical confidence interval.

Pool archived paired-card training plus four earlier independent exact-seven evaluation panels. Keep one example per canonical scorecard and prefix seed; leave each entire retained board out to assess each parameter combination. Choose k (4,2), radius (0.20,0.35) and unanimity margin (0.10,0.02) by mean BP of the actual cross-validated choices, with more conservative configurations first for ties. Fit a conventional ridge (lambda .25) to the same archived signed labels and standard aftercard feature differences; its override margin is +.05. Frozen v2 is the no-change reference. No outcome from the fresh games enters either fit.

The 256 fresh prefix games start at 947001000. Use selection hashes from 947101000 and the established balanced natural-stop selector: twelve distinct cards per phase, six zero alternatives and six positive alternatives. Controls have no training game or canonical board overlap. Keep every prespecified card, including abstentions; this panel estimates gain conditional on these comparisons, not general incidence. Lock forecasts before 16 common paired streams per board from 947201000+128i. All options retain frozen v2 continuation and share the optimal exact last seven. Decisions at known dice vary only by scoring field. Long-term differences are Monte Carlo estimates. Intervals use independent card means.

~~~sh
bash run_category_competition.sh local >/tmp/local-control.json
cmp /tmp/local-control.json local-aftercard-control.json
node category-competition-control.mjs unused local --plan >/tmp/local-plan.json
python3 local-aftercard-report.py
~~~

## Independent result

A preregistration integrity assertion caught a repeated canonical card before confirmation. Excluded overlapping cards from training, preserved every selected control board, and performed selection using only the remaining 119 archived boards. All four-neighbor configurations tied at zero archived mean gain; two-neighbor rules scored −0.0027 to −0.0093 BP per board. Tie-break locked four neighbors within 0.20 with every signed label above +0.10 BP.

| Phase | Census eligible / measured | Any route match / supported / switched | Local minus frozen | Linear minus frozen BP per selected board [nominal 95%] |
|---|---|---|---:|---|
| Opening | 712 / 12 | 11 / 1 / 0 | 0 | −0.0743 [−0.2443,+0.0958] |
| Midgame | 1285 / 12 | 9 / 0 / 0 | 0 | −0.0011 [−0.0676,+0.0654] |

Only the opening Choice to Sixes control at 947001041 had four local matches. Their labels did not justify the challenger; independent outcome estimated −0.605 BP. No realized local switch or loss. The linear comparator changed seven choices, worst −0.899 BP on 947001088 (Fives to Fours). Local minus linear +0.0377 [−0.0477,+0.1231] across 24 cards. The observed local difference from frozen is identically zero by construction; general policy uncertainty remains. A separate plan replay matched all choices and neighborhood lists.

The missing resource is replication **within** comparable routes: 20 of 24 cards had at least one orientable match but just one had four nearby independent boards. Before another fit, collect paired labels from multiple distinct games within the same phase, field pair, positive/zero status and similar remaining capacity. Reserve new boards for evaluation. Relaxing the support rule now would reuse the holdout. No adoption.
