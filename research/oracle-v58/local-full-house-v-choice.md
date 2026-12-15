# Opening and midgame: Full House vs Choice 20–24

Compare two legal places to record the same Full House roll. Full House spends one of four filled-category slots; Choice advances a summed threshold and consumes one Choice slot. This is a new decision family, not another gate for the previous number-row switch. Restrict to reachable unfinished Choice thresholds, an unspoiled Full House row, and Choice scores 20–24; Choice 25 is not modeled as an adopted v2 rule.

Take the first four qualifying roots per phase (opening t22–28 and midgame t12–21) and frozen v2 incumbent (Choice or Full House) from the seeded prefix scan. Force either score, use identical frozen v2 choices after the intervention and resolve the last seven turns exactly. Screen on 32 paired continuations (nomination threshold +0.04 Big Points), and estimate all alternatives on 192 disjoint paired continuations per root. The prespecified strong local bar is fit >+0.04 and control mean minus 2.5 standard errors >+0.04. A local pass alone does not admit a policy. Quota results are not representative frequencies or whole-game gains.

Run `node research/oracle-v58/local-full-house-v-choice.mjs /path/to/exact-boundary-batch` with the exact-seven integer build.

## Results

The full cap of 4,096 prefixes yielded no eligible positions where the frozen policy recorded Choice, so **only Full House → Choice** was tested. All eight scored positions happened to have an empty Choice row (100 points to the threshold with four slots); the data do not establish anything for partly filled Choice rows, where sacrificing a House slot may be more worthwhile. The four opening positions came from three prefixes; the four midgame positions came from four. The comparisons are descriptive and conditional on these roots.

| Phase | Roots | Nominees | Mean paired change | Range by root |
| --- | ---: | ---: | ---: | ---: |
| Opening | 4 | 0 | −0.677 | −1.118 to −0.371 |
| Midgame | 4 | 0 | −0.951 | −1.437 to −0.361 |

Each difference was negative even using the wider upper bound (mean plus 2.5 standard errors) on its fresh continuations. 3,534 exact endpoints counted across batches; 40 cold comparisons agreed. A first run timed out during exact evaluation; the completed result uses smaller batches without changing roots, continuations, cap or seeds. There is no candidate to test over whole games. No rule admitted. For a test beyond empty Choice rows, condition on populated reachable Choice, rather than enlarging the same quota sample.
