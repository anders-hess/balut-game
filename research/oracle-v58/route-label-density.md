# Replicate labels within frequent scoring contexts

Two disjoint censuses of 512 natural games each: training 947301000+, control 947401000+. At naturally scored positions compare the frozen field to the highest v1-rated alternative of each type (positive/zero, at most 0.4 BPIV below frozen). Define cells by phase, sorted category pair attached to positive/zero status and at least two slots versus one, and whether the alternative is a scratch. For each phase separately take the most frequent training cell of each alternative type capable of supplying five new training and three new control roots. Capability uses only card identity and distinct seeds, never outcomes. Hash order within cell; globally distinct prefix games and canonical boards.

The archived-neighbor gate is selected exactly as before on archived training only with control overlap excluded. Freeze the same gate for the augmented comparison, changing only the available labels. For each new root, 12 paired suffixes from disjoint blocks 947501000+ and 947601000+, identical frozen v2 continuation and optimal exact-seven endpoint; cold recomputation verifies one endpoint per root. Selection deliberately enriches four structural cells, so no whole-game gain or general incidence estimate. Compare neighbor support, changed recommendations and control BP versus frozen v2. No promotion without independent paired complete games.

## Results

The two recurrent pairs in both phases were Choice/Sixes (both positive) and Fours positive vs Balut zero. Control counts of eligible comparisons were 306 and 483 in opening, 401 and 380 in midgame. These are comparison counts, not counts of unique games or occurrences of actual changes. Across 32 chosen roots, evaluate 384 paired continuations; 19 of 20 new training rows survived archive deduplication. Replaying natural selection reproduced every selected seed.

| Phase | Control cards | Four close neighbors, old → augmented | Changed choices, old → augmented | Net BP vs frozen v2 |
|---|---:|---:|---:|---:|
| Opening | 6 | 3 → 3 | 0 → 0 | 0 on all six |
| Midgame | 6 | 0 → 0 | 0 → 0 | 0 on all six |

The locked gate remained four matches at distance at most .20, all above +.10 BP. Adding broadly matching route labels did not increase local support at all. Both gates produced no decision changes, so policy difference on this panel is identically zero; hypothetical alternatives were estimates, ranging from −.576 to +1.313 BP on only 12 paired suffixes per root. That spread is not evidence for a generally better choice. Next distinguish route match from geometric proximity: if testing local support again, select new training labels by distance to independent unlabeled target scorecards rather than random examples within coarse route cells. Lock gates and reserve target outcomes before the training search; don't loosen the radius to manufacture a switch.

Reproduce: `bash run_route_label_density.sh >/tmp/density.json`, then `cmp /tmp/density.json route-label-density-results.json`. Inspect the prespecified plan without the exact solver: `node route-label-density.mjs unused --plan`.
