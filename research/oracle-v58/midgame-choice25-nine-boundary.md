# Does the Choice 25 gain survive nine exact concluding turns?

This is a fixed-cohort interaction test, not a third independent replication. Reconstruct the changed games from all 8,192 streams of the previous larger replication (501 triggered pairs). Freeze the same choices at 15–18 turns left and retain V1 until nine turns remain; evaluate each reached scorecard before the first roll with the integer Bellman solver. Reuse the same dice innovations across arms. Non-triggered pairs have identical scorecards and contribute exactly zero.

Recreate the archived seven-turn integer difference for every changed game, including V1's ninth and eighth remaining turns, then compare the nine-turn difference within the very same seed. Recheck a fixed subset of nine-turn pairs cold. A capped nine-turn pair is explicitly excluded from the matched nine-vs-seven comparison and separately counted; its seven-turn value is not mislabeled nine-turn. We measure the expected final score after integrating out the optimal tail, not realized complete-game outcomes under the nine-turn policy.

Reproduce with `bash run_midgame_choice25_nine_boundary.sh`.

## Result

- Exact nine-turn values were available for 500 of the 501 changed pairs at the fixed 250,000-state limit. All 32 cold nine-turn checks matched, and all 501 seven-turn integer differences matched the archive.
- Across the 8,191 comparable games, the mean rule gain was +0.00706 expected BP with nine exact turns (approx. 95% sample interval +0.00255 to +0.01157) versus +0.00835 under the seven-turn continuation. The paired interaction was −0.00128 BP (−0.00466 to +0.00210), not a reliable difference.
- To include the unresolved game without estimating it, bound either optimal expected score by the universal final-score range [−2, 32] BP. The missing paired contribution is therefore bounded by [−34, 34] BP. The full fixed-cohort mean lies within +0.00291 to +0.01121 BP in either case. This is a deterministic bound for these draws, not a population confidence interval.

The small benefit survives on this cohort under the stronger continuation; this does not generalize to every board. Next test an independently seeded combined policy against unchanged V1 and exact nine alone. No production change.
