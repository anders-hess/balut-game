# One roll left: can the frozen aftercard value improve the first action?

Research only. Base d6f7ec5aa2adad466bd4eae72ea8b870ab1ebcf3. Use 512 consecutive frozen-policy games, first prefix 943001000. Opening = turns remaining 27–22; midgame = 21–12. Count every reached decision with one roll left. Compare when v1 stops or releases exactly one die. Give the shared aftercard regression from paired-card-value-results.json the same slate: stop with frozen scoring, or release any single die (distinct held multisets). Fixed incumbent tie break within 1e-10. All comparisons share frozen scoring, including on a v1 stop. This isolates selection of the hold or stop class. Multi-die v1 releases are outside scope.

For each action enumerate all six faces, respecting physical held dice. At each final face apply the frozen scorer then evaluate the resulting card with the same archived regression. The score field the frozen policy would use if stopped now defines the available route. In each phase choose the two routes with the largest **number** of disagreements, then the first two distinct games per route in a deterministic hash order. No sorting by predicted effect. All eight challengers are fixed before any rollout. Screen eight paths per card and independently measure 24, using root offsets of 128. Screening is a replication diagnostic and cannot alter selection.

Evaluate each score successor on the same future dice using the archived frozen continuation, then integrate the optimal seven-turn pre-roll value. All option weights sum to 7776, including deterministic stops. Differences use integer numerators until the final BP conversion; first boundary card in each panel checked cold. Thus current roll and final tail are exact; the intervening future and the mean over natural positions are sampled. A signed difference always means challenger minus reference.

Run from this directory:

~~~sh
node last-roll-routes.mjs --plan
bash run_last_roll_routes.sh > /tmp/routes.json
cmp /tmp/routes.json last-roll-routes-results.json
python3 last-roll-routes-report.py /tmp/routes.json
~~~

The phase means give each selected card equal weight. Nominal 95% t intervals use four independent root means and three degrees of freedom. With two games per selected route they are descriptive; they do not estimate a population-wide policy effect.

## Observations

Opening: 29/1,359 eligible disagreements (2.13%) among 2,878 observed decisions. Midgame: 142/2,316 (6.13%) among 4,821. Choice and Fours accounted for 21/29 and 94/142 disagreements. Four panel challengers stopped immediately and four changed the held dice; all eight incumbents rerolled.

| Phase | Cards | Screen BP | Independent control BP | Nominal 95% interval | Positive / negative card estimates |
|---|---:|---:|---:|---|---|
| Opening | 4 | −0.220 | +0.084 | [−0.079, +0.247] | 3 / 1 |
| Midgame | 4 | +0.184 | −0.067 | [−0.458, +0.325] | 1 / 3 |

Both phase means changed sign across panels. Largest estimated loss: midgame seed 943001209, stop in Fours for 16 versus keeping four fours and rerolling the two, −0.279 BP. Even the same stop in Choice for 26 versus keeping two fives and two sixes gave −0.040 and +0.288 on different cards. A single plausible decision is insufficient evidence for a policy. Whole-game impact remains unmeasured.
