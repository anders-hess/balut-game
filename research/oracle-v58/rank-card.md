# Ranking a frozen slate at the last reroll

Screen 192 consecutive natural frozen-policy prefixes starting at 939001000. Count each reached final reroll at 22–27 turns remaining (opening) and 12–21 (midgame). Eligibility requires V1 timing/hold to be representable, with at least three distinct actions in the slate: banking with the frozen scorer and every distinct hold of four dice. A hold is a multiset. Rank by the archived shared scorecard fit applied after frozen scoring, averaging all six faces of the spare die. The raw recommendation breaks ties in favour of V1, then the first maximizing option. The archived conservative gate requires +0.05 predicted BP over V1. V1 supplies its first choice. Neither its lower rankings nor other sizes of hold are evaluated.

Before evaluation select four raw disagreements per phase, one per seed, prioritizing unseen bank categories and sorted dice patterns, then the smallest deterministic hash. Save ordered action slates, predictions, and recommendations. No fitting. Compare all actions on the same 16 future streams per root (consecutive disjoint blocks from 939101000). Current faces have equal integer weights; a bank is deterministic. The common frozen continuation is simulated until seven remaining, then the solver integrates optimal play exactly. Check cold integer parity on the first endpoint of every third root. All results are local to these selected disagreements.

The sample winner maximizes the mean over the 16 streams. Its measured advantage over any preselected action is upward biased by taking a sample maximum. Paired contrasts of preselected actions avoid that selection bias. The report tests every pair using paired t intervals with Bonferroni adjustment within each root (95% family coverage, approximate with 16 streams). A top action is distinguished only when it beats every other action under that test. Phase intervals summarize variation across the four deliberately selected cards and are descriptive.

Run from this directory with `bash run_rank_card.sh > /tmp/rank.json` and `python3 rank-card-report.py /tmp/rank.json` (SciPy).

| Phase | Eligible / reached | Raw / gated switches among eligible | Sample top matches V1 / raw / gated | Mean gap to measured top, BP (V1 / raw / gated) |
|---|---:|---:|---:|---:|
| Opening | 509 / 1,077 | 5 / 4 | 2 / 2 / 1 of 4 | 0.045 / 0.195 / 0.227 |
| Midgame | 800 / 1,833 | 60 / 43 | 2 / 2 / 2 of 4 | 0.070 / 0.210 / 0.202 |

On the eight audited cards V1 always rerolled. The raw model switched to bank on three opening cards and to another hold on five cards across both phases. Banking had the largest observed mean on one opening card. The seven other observed winners were holds. Raw minus V1 averaged −0.150 BP in opening (descriptive interval −0.634 to +0.333) and −0.140 in midgame (−0.780 to +0.500). The gated contrasts were −0.182 and −0.133 respectively. Worst sampled model losses were 0.539 for banking in the opening and 0.711 for changing holds in midgame.

Only two measured top choices beat every competitor after within-card multiplicity adjustment, both V1 holds. On seed 939001138, dice 1-4-4-4-4, banking lost 0.242 BP relative to V1. On 939001079, dice 4-6-6-6-6, the model's alternative hold lost 0.711 BP. Across the other six cards, four distinguished some lower-ranked actions and two distinguished no pairs. The raw model won four observed comparisons against V1 and lost four, but its largest losses exceeded its largest wins. The pilot supplies no basis for adopting the ranking or its gate.
