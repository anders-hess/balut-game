# Close stop and one-die hold decisions

The frozen shared scorecard fit selected V1's action in all 12 paired comparisons. The local policy contrast was exactly zero on these roots, including the worst case. Eleven forced challengers had negative suffix means. The exception, seed 938601081, gained an estimated 0.064 BP (nominal path interval −0.232 to +0.360).

| Phase | Roots | Switches | Forced challenger minus V1, BP | Nominal 95% interval over roots |
|---|---:|---:|---:|---:|
| Opening | 6 | 0 | −0.223 | −0.410 to −0.035 |
| Midgame | 6 | 0 | −0.183 | −0.232 to −0.134 |
| Combined | 12 | 0 | −0.203 | −0.296 to −0.110 |

Opening seed 938601080 lost the most by banking 10 in Fives instead of rolling the spare die (−0.519 BP, path interval −1.164 to +0.126). The worst midgame challenger changed the four held dice at seed 938601033 (−0.256 BP, −0.435 to −0.078). All intervals use 1.96 standard errors. Root intervals summarize the deliberately balanced sample. With only six roots per phase they give limited precision and cannot establish population switch frequency.

**Selection before suffix evaluation.** Traverse 96 consecutive natural frozen-policy prefixes starting at 938601000. Consider the last reroll at 22–27 or 12–21 turns remaining. Within each decision type retain the highest model-ranked alternative to the current action, restricted to banking or rolling a single die. Keep contrasts within 0.25 BP in absolute predicted value. Select three per phase and type, one per seed, prioritizing new bank categories and sorted dice patterns with a deterministic hash tie-break. The sample covers seven bank categories and twelve patterns. V1's initial action ID matched the reference action on every selected root. The test compares each selected pair only; other legal holds could rank differently.

**Valuation.** Use the archived shared score-only weights and original +0.05 BP switch margin. Enumerate all six equiprobable current faces and use the frozen scorer on each resulting roll. Each root has 12 independent subsequent streams starting at 938701000 + 12 times its index, shared by both actions and all faces. Use the same frozen continuation to seven remaining, then solve for optimal final Big Points by integer Bellman recursion. Four roots also check a shared result against a cold numerator. The intervening turns are sampled. Neither their value nor the full game is solved by enumerating the current die. This experiment supports retaining V1 on the selected pairs.

Reproduce from this directory:

```sh
bash run_close_card.sh > /tmp/close.json
cmp /tmp/close.json close-card-results.json
node close-card-report.mjs /tmp/close.json
```
