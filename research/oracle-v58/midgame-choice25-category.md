# Hidden Choice 25 vs banking Fives or Sixes

Two exploratory roots in the earlier hidden-category audit favored Choice 25 over Fives 15 or Sixes 18. This is a new, frozen category-only holdout. It is not the previous Choice 25 stop-versus-reroll experiment. V1 already considers Choice internally; this screen uses absence from its visible suggestions only as a trigger.

## Protocol

- Use 1,024 new V1 game prefixes, seeds 4259401000–4259402023. Test one actual stopping decision per prefix, cycling 15–18 turns left with 256 starts each.
- Override only if Choice is open, scores exactly 25 but is absent from V1's displayed actions, and V1 banks at least three Fives or Sixes. No estimation gate, changes to other actions, or eligibility tweaks after observing results.
- Pair 96 fresh dice streams per eligible root, separate from the discovery experiment. Continue both choices with the same V1 policy to seven turns left, then use the exact expected endgame value. Recheck the first four exact endpoints per root with a cold batch. The changed move is the only intervention; this is not a repeated full-game policy or a proof of exact midgame value.
- Report mean change per start (zero at ineligible roots), conditional difference at triggered roots, and directions in the two disjoint 48-stream panels. Compute approximate intervals across independent starts, not across repeated continuations.

Run `bash run_midgame_choice25_category.sh` to recreate the JSON.

## Result

| Metric | Held-out result |
|---|---:|
| Triggers | 23 / 1,024 (2.25%) |
| V1-relative gain per start | +0.00124 BP (approx. 95% interval −0.00131 to +0.00379) |
| Mean at triggered starts | +0.05525 BP (−0.05855 to +0.16904) |
| Estimated wins/losses at triggers | 16 / 7 (13 positive in both 48-stream panels) |
| Exact endpoints / cold parity | 4,416 / 92 |

Do not adopt the override. The held-out mean does not securely beat V1 and some losses are substantial. All observed triggers happened after the final roll, although earlier V1 stops were eligible. Descriptive split (not a second confirmatory test): exactly three matching dice averaged +0.14244 BP across 16 triggers (13 positive); four Sixes averaged −0.14405 across seven. Freeze the exactly-three rule and test it on fresh starts before relying on this split. Report per-start gain as well as improvements at triggers, and keep the V1 live app unchanged.

Original first 64 starts reproduced their trigger output byte-for-byte; report regenerated identically from the raw scan and audit. All audit roots agree with V1's actual recommendation. Three existing scoring/transition checks passed.
