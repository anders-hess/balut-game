# The opportunity cost of an early scratch

Separate category choice from the decision to stop. Use the first eight qualifying V1 stops in each of four fixed cells: 24 or 16 turns remaining, and V1 taking a scratch or taking a positive score, respectively. Seeds start at 4258991000 with a fixed scan cap of 4,096. A stop qualifies only if the other action family is legal. Verify V1 against the unmodified application entry point. This stratified experiment samples intentionally rare decisions and cannot estimate their frequency or whole-game impact.

The challenger is the highest-valued category **of the opposite family** under the exact expected value of a feasible fixed-category continuation. Its nomination uses only the scorecard and the dice at the decision, independent of both evaluation panels. The difference between two feasible lower bounds is not a bound on the optimal gap. No competitor changes when to stop, what to reroll, or any continuation choices. Both contenders continue with V1 to the start of the final seven turns and then use the exact integer optimum. Sample 16 paired continuations for the diagnostic, plus 24 independent paired continuations for evaluation, with disjoint seed blocks. Compare the opposite-family contrast and the prespecified policy that takes that candidate only when the diagnostic mean is strictly positive. Treat choosing either rival before the exact-seven boundary as estimated, not certified. Use root-level intervals and don't pool the strata.

For each swap record the change in Small Points, already earned category Big Points (excluding the small-point bonus), and the algebraic maximum *total* category Big Points still available from the card. The algebraic ceiling uses each slot's maximum raw score; it is not feasible expected value. Compare these three quantities immediately and at the pre-roll exact-seven boundary under the independent evaluation panel. This measures how continuing play can offset a deliberately conceded row or positive score, rather than assuming that a zero always discards more expected BP than using up a slot of a positive category.

```sh
bash run_early_scratch_panels.sh /tmp/early-scratch-panels
```

The runner verifies the exact denominator and cold-replays the first batch of both panels on the first root of every worker; it also checks the first two output rows reproduce byte-for-byte. The archived per-root report can be re-summarized with the JavaScript entry point, and nominees can be reconstructed without outcome data. No production changes.

## Results (held-out evaluation panel)

Eight fresh starts per cell. All changes below are the challenger minus V1. Parentheses are approximate root-level 95% intervals, which are particularly noisy at n=8.

| Turns left | V1 choice → challenger | Expected final BP | Diagnostic-positive gate (changed roots) |
|---|---|---:|---:|
| 24 | scratch → positive | −0.312 (−0.605, −0.019) | −0.020 (3/8) |
| 24 | positive → scratch | −1.148 (−1.810, −0.485) | 0.000 (0/8) |
| 16 | scratch → positive | −0.305 (−0.639, +0.028) | −0.010 (1/8) |
| 16 | positive → scratch | −0.733 (−1.137, −0.328) | +0.016 (1/8) |

All 16 V1 scratch starts used Balut, and most nominated scratches on V1-positive starts used Straight. Thus the results are contrasts for these particular nominees, not a proof that the full opposite family was worse. At 24 turns, the nominated positive replacement for V1's Balut scratch added +5.88 Small Points immediately and still +5.91 at the exact-seven boundary, but lost −0.312 expected final BP. At 16 turns the same direction gained +17.66 Small Points at the boundary, still with a −0.305 BP point estimate. Conversely, replacing an opening positive score with a scratch gave up 18.75 Small Points immediately and 17.28 at the boundary. The algebraic category ceiling recovered from −3.75 immediately to +0.32 at the boundary, but this did not translate into better expected final BP. Neither raw points nor theoretical headroom alone ranks the choices reliably.

The screening gate switched five of 32 choices across the four strata; its only positive stratum reflects a single changed root. No strong case for adoption. The scope was one decision and a fixed hybrid continuation, not a whole-game claim. Across the two panels we verified 2,560 exact endpoint values plus 128 cold parity checks. Nomination regenerated exactly (SHA-256 `62d1bee3ceca39a4a3787aa823b27ea06be5a4b908671d534a86a32c777ef23e`). Next, rather than broadly overriding scratch categories, target the different question of stopping versus using the last reroll under a common category policy.
