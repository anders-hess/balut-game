# Does an extra roll beat scoring a guaranteed low Straight?
17 December 2026. Research only. Reverse the timing comparison: when V1 already stops with a low Straight, try rerolling exactly one die. This differs from earlier Straight audits, which changed the category at the same stop.

Replay 4,096 natural prefixes, seeds 936701000–936705095. Screen 22–28 turns (opening) and 12–21 turns (midgame). With exactly one reroll remaining and V1 scoring Straight 15, compare all five possible one-die rerolls. There were 280 opening occurrences (207 unique board/hand positions) and 472 midgame occurrences. Select six deterministic distinct boards per phase without using rollout results. The actual six physical die values are integrated exactly in all reroll options. Rerolling the 1 retains the low Straight with probability 1/6 and upgrades to high Straight with probability 1/6; any other die retains the low Straight with probability 1/6 and cannot make high Straight. Non-Straight fallbacks use the frozen scorer.

Both arms use common subsequent innovations under the frozen joint policy, with an exact final seven turns. Compare 32 selection and 64 disjoint test continuations per board, starting at 936801000 + 128 × board index. Selection requires an estimated +0.035 BP or more. 5,327 exact endpoints and 80 matching cold comparisons. Early continuation values remain estimates.

* **Opening:** none of 30 rerolls qualified. All 30 estimates on fresh paths favored taking Straight; best one-die alternative on any sampled board was rerolling the 1, −0.638 BP, nominal 95% [−0.940,−0.336].
* **Midgame:** none of 30 rerolls qualified. All 30 estimates favored taking Straight; closest alternative was rerolling the 1, −0.423 BP [−0.557,−0.290].
* Rerolling the 1 was the best estimated alternative on all 12 held-out boards, but remained clearly worse than stopping. All 60 paired intervals were negative at the nominal 95% level (not multiple-testing adjusted). This is a local audit; it does not prove stopping is always optimal, or cover holds releasing multiple dice.

No changes to V2 or the app. Keeping the guaranteed low Straight is the right default for this tested family. Move to a scoring-aware hold comparison selected by disagreement rather than testing another fixed motif.

Run `node research/oracle-v58/local-low-straight-reroll.mjs <exact-boundary-batch-binary>` using the previous exact integer configuration.
