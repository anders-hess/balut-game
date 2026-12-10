# Nine exact finishing turns at a lower budget

Re-test the [original ninth-turn gain](nine-turn-expectation.md) on 96
disjoint V1 game prefixes, with a real 150,000-state limit and a 12-second
timeout. The comparison starts from the same first roll and keeps the final
eight turns exactly optimal in both arms. Only the ninth-to-last turn changes.
All gains below are exact expectations conditional on the tested positions;
none are inferred from sampled end scores.

- **90/96 exact:** 82 improved strictly and eight tied. Six hit the state
  cap, none timed out. The 90 solved positions averaged +0.06723 BP,
  including +0.04414 after the first choice.
- **+0.06303 BP averaged across all 96** for the policy that falls back to
  the eight-turn strategy on any cap. The nominal across-position
  interval is +0.04965 to +0.07641 BP. A failure represents playing the
  baseline, not knowing its difference from the capped optimum.
- **1.91 s median, 4.44 s p95** over all attempted native calls in eight
  concurrent offline workers, including failures (max 4.68 s). This is
  actual latency at this state cap, not latency on a player's device.
- The eight-turn successor parity check matched all 30 audited numerators.
  A retrospective 100,000-state cap would cover 67/96 and retain
  +0.05022 BP on average. Its runtime was not measured.

The gain is similar to the first cohort with predicted 150k fallback
(+0.06204 BP), but the native cold latency remains material. These
benchmarks do not integrate a deployment, claim realized whole-game
improvement, or show stronger opening or midgame play.

Reproduce with `bash run_nine_turn_expectation.sh --holdout`; check
[frozen output](nine-turn-expectation-holdout-results.json) with
`node nine-turn-expectation.mjs --holdout --frozen`. The original check
still passes without the holdout flag. Next check how much of the
tenth-turn frontier is tractable under a concrete cap.
