# Does a bad paired prefix mean the Choice advice was bad?

The [replication](local-choice-replication.md) won on average but some
prefixes lost about five Big Points. A single shared dice stream cannot
determine whether the choice itself was poor. Reconstruct the two
worst single-switch prefixes among the three recorded worst for each
isolated phase. Recreate each game's first (and only) switched score,
asserting the exact original action IDs and turn. As a comparator,
take eight first qualifying switches per phase from separate natural
V1 games, independent of later outcomes; this is a sample of switched
positions, not of all games.

For each of 20 boards, force the two scoring alternatives, replay V1
for both from there, and integrate the exact seven-turn tail. Use 96
new common random streams per board, split in two sets of 48 for a
consistency check. The model predicts positive at these roots by
construction. Any negative holdout result is a diagnostic of a possible
conditional weakness, not a basis for a universal cutoff. The report's
negative interval flags are nominal, not simultaneous; the four
worst prefixes were deliberately outcome-selected.
No model is refit or changed.

```sh
bash research/oracle-v58/run_local_choice_loss_audit.sh
```

## Results (fresh paths)

| Original position | Old paired-prefix difference | New expected BP diff. | Nominal per-root interval |
|---|---:|---:|---:|
| 23 left, Sixes 12 → Choice 24 | −4.986 | +0.565 | +0.292 to +0.838 |
| 23 left, Sixes 24 → Choice 29 | −4.694 | −0.228 | −0.612 to +0.156 |
| 17 left, Fives 15 → Choice 25 | −5.231 | +0.152 | −0.015 to +0.319 |
| 16 left, Sixes 18 → Choice 28 | −4.372 | +0.247 | −0.098 to +0.592 |

The most negative old prefixes mostly did not repeat as negative
expectations. Sixes 24 → Choice 29 remains a possible bad switch:
+0.029 in the first 48 paths and −0.486 in the next 48. That is not
sufficient to isolate a true local loss, and does not justify removing
that row or changing the gate. The eight natural switches in each
phase all had positive sample means, averaging +0.332 early and +0.244
midgame conditional on switching. These are tiny conditional cohorts,
not additional whole-game gains.

3,840 exact main queries, plus 40 independently solved cold checks.
The root evaluation deliberately uses the same V1 continuation until the
tail, so this is not a proof of conditional optimality, nor does it test
interactions with subsequent adapted decisions. The replicated candidate
remains frozen for research. Start testing a different facet, such as
the final reroll hold, with a scoring continuation common to both arms.
App and draft PR unchanged.
