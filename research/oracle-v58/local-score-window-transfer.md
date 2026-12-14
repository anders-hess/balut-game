# Does the joint scoring improvement transfer to uncovered turns?

The current offline Choice-first plus number-row candidate was tested with
22–24 and 15–18 turns remaining. That does not include the first four turns
or cover the gaps between and after its tested windows. Leave the existing
candidate unchanged in its original windows and test extensions separately:

- First four turns: 25–28 remaining, use opening calibration.
- Between existing windows: 19–21 remaining, use midgame calibration.
- After the original midgame window: 12–14 remaining, use midgame calibration.

The calibration phase is selected explicitly; the actual turns remaining and
actual board still go into the score computations. The number model and the
Choice-first precedence are unchanged. The candidates change only positive
category choices, never stopping, holds, or scratches. Nothing changes with
8–11 turns remaining or during the exact seven-turn tail.

4,096 disjoint seeded games, six arms (pure v1, existing joint, each window
added alone, all three together), common random dice and common exact final
seven turns. Compare each extension principally with existing joint scoring.
A combined performance number against pure v1 cannot establish that the
extensions added value. Approximate intervals use paired games; multiple
window comparisons and a fixed sampled horizon make independent replication
important before broadening coverage. No live change.

```sh
# Compile the integer boundary solver as in local-score-aware-hold.md.
node local-score-window-transfer.mjs /tmp/oracle-exact
```

## Results (first held-out transfer)

| Window added | Incremental BP/game vs existing joint (approx. 95%) | Changed games | Wins / losses vs existing |
|---|---:|---:|---:|
| First four | +0.0550 [+0.0287, +0.0813] | 955 | 594 / 333 |
| Between windows | +0.0504 [+0.0280, +0.0729] | 984 | 613 / 359 |
| Later middle | +0.0379 [+0.0253, +0.0505] | 836 | 560 / 269 |
| All three | +0.1183 [+0.0840, +0.1527] | 2,204 | 1,381 / 796 |

Combining the windows is not additive; the scorecard diverges and can change
later nominations. With all extensions the gain over v1 was +0.2461
[+0.2049, +0.2872], vs +0.1278 [+0.0987, +0.1568] for existing joint on the
*same* games. 9,015 compressed boundary states evaluated, plus 16 exact cold
checks. For each arm, a game with no added switch was verified to have the
same boundary card as the existing joint arm.

There were large losses on some matched paths: for example seed 922802298
lost 9.240 BP with the middle gap extension alone (Sixes 18 → Choice 24 at 20
remaining). The first four-turn arm's worst was −7.207 (Sixes 18 → Choice 25,
26 remaining). These are trajectory differences, not estimates of isolated
decision regret. Replicate on independent full games and use independent
counterfactual continuations to check the major downside cases. Keep this
candidate in research; do not infer improvement of unmodified facets.
