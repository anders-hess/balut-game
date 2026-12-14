# Last-roll selection on one set of continuations, confirmation on another

**Question.** Earlier last-roll residual fits either made no changes or failed to
improve middle-game predictions. Can a small, independent confirmation gate
recognize when a competing stop or one-/two-die reroll is genuinely better?
This estimates the quality of an offline selection rule/teacher, not mobile
latency, or unconditional whole-game superiority.

## Frozen protocol

- Use the first eligible last-roll position per seed, stratified across
  opening/middle and v1 stop/hold (eight roots per stratum). Retain the best
  closely competing v1 action in each of stop/one released die/two released
  dice, if within .22 BP of v1. This is a restricted action/position class.
- Integrate each outcome of the last die roll by exact multiplicity out of
  36. For each distinct resulting score, use the same frozen scoring
  continuation and exact seven-turn tail. Validate action-weight conservation
  and compare two native cold exact solves per root.
- Nominate the highest paired mean on paths 0–15 only if at least .06 BP above
  v1. Accept that same alternative only if the approximate one-sided lower
  bound (mean − 1.645 SE) from unrelated paths 16–31 exceeds .02 BP. The
  remaining 64 paths are hidden from both decisions. The simple control picks
  the best paired mean using all 32 selection paths at a .06 BP gate without
  independent admission. Show uncertainty and downside on held-out paths.
- Fresh root and suffix bases are 924501000 and 924601000. Same exact tail in
  every branch; estimates of earlier continuation are not exact whole-game
  values. No Choice-25 strategy change. Screening results from this enriched
  panel do not establish rule incidence across all games.
- Run the exact build from [the prior experiment](local-field-premium.md),
  then `node local-stop-hold-independent-screen.mjs <binary> > panel.json`
  and `node local-stop-hold-independent-checks.mjs panel.json`.

## Fresh result

| Phase | Roots | Nominees | Confirmed switches | Ungated switches | Ungated BP/root, approximate 95% |
|---|---:|---:|---:|---:|---:|
| Opening | 16 | 4 | 0 | 3 | −.0162 [−.0407, +.0083] |
| Middle | 16 | 5 | 0 | 5 | −.0079 [−.0442, +.0284] |
| Overall | 32 | 9 | 0 | 8 | −.0120 [−.0336, +.0096] |

The independent gate is safe on this panel only in the literal sense that it
never switches. Five of eight naive switches had negative held-out point
estimates; the worst was rerolling two dice while holding three fours
(−.191 BP; approximate 95% [−.547, +.164]). No individual loss is established by
that interval. There were 29,013 exact shared endpoints and 64 cold checks.
Neither policy is a whole-game candidate on these results; no full games were
run and nothing should be adopted. Next investigate cross-fitted continuation
control variates or exact evaluation of the next field competition rather
than refitting this gate on the validation panel.
