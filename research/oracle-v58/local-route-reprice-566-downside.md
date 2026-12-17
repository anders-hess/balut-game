# Were the biggest 5-6-6 losses bad choices?
17 December 2026. Research only. The broad 5-6-6 rule did not show a reliable whole-game gain over 73,728 paired schedules. This audit separates extreme shared-prefix outcomes from which action has greater estimated value on the same board.

Select the three worst and largest positive combined outcomes in each phase, restricted to trajectories with precisely one switch in the two published game batches. Recreate each from the unchanged common prefix and verify turn, physical dice, original policy action, and exact Sixes→Choice opportunity counts. Enumerate the present choice with exact fair probabilities (1, 6, or 36 physical outcomes, coalesced by score). Use 32 diagnostic plus 64 independent control futures (937501000 + 128 × board index), with a frozen continuation to the common exact seven-turn solver. All eight boards are evaluated regardless of the diagnostic result. 9,352 exact boundary evaluations and 134 matching cold checks. Intervals are nominal, not multiplicity-corrected or representative of all boards.

| Phase | Seed | Original paired delta | Fresh conditional BP delta (approx. 95%) |
|---|---:|---:|---:|
| Opening | 937439213 | −6.752 | +0.282 [+0.116,+0.449] |
| Opening | 937420758 | −4.733 | −0.015 [−0.255,+0.225] |
| Opening | 937402795 | −4.244 | −0.033 [−0.224,+0.158] |
| Opening | 937415415 | +8.585 | +0.409 [+0.261,+0.558] |
| Midgame | 937418630 | −5.113 | +0.021 [−0.117,+0.159] |
| Midgame | 937401839 | −5.041 | −0.032 [−0.158,+0.093] |
| Midgame | 937426490 | −4.966 | +0.213 [+0.036,+0.391] |
| Midgame | 937417307 | +4.618 | −0.111 [−0.175,−0.048] |

None of the six largest-loss boards had a clear negative continuation estimate. The largest apparent loss had hand 2-3-5-6-6 at t23; releasing the 2 and 3 instead of releasing the extra 6 was estimated +0.282 BP. An opening board with the same hand and the largest original gain also favored the candidate. A midgame control that happened to win its sampled schedule (hand 1-5-5-6-6) actually had a nominally negative expectation. The audit shows why the initial outcomes are not actionable labels and does not establish that the broad rule is safe.

Freeze a narrower exploratory rule for independent full-game testing: at 22–28 remaining, hand 2-3-5-6-6, V1 holds 2-3-5-6, and the unchanged original nominee picks 5-6-6. This is post-discovery and requires new whole-game evidence. Keep midgame and all other holds unchanged; no app or PR edits.

Run `node research/oracle-v58/local-route-reprice-566-downside.mjs <exact-boundary-batch-binary>`.
