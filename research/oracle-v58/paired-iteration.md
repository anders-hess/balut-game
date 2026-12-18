# One paired rollout improvement step

The incumbent for both prefixes and continuation is the parent experiment's frozen function in paired-card-value.mjs. It keeps V1 timing and holds and applies the archived scoring refinements, including the 8–11-turn scoring branch. Use its exact optimal seven-turn endpoint in both arms. The experiment neither fits weights nor searches for a winner among rollout estimates.

Scan 128 prefixes from 941201000. Separate 22–27 and 12–21 remaining turns. At actual positive stops consider the strongest other positive category by BPIV. At one-die last rerolls consider banking the frozen scorer's positive category. Retain disagreements where the archived scorecard predictor favors this single challenger by at least 0.05 BP. Within each phase and decision type take up to two distinct seeds, preferring new challenger fields and dice patterns, then ordering by hash. Selection uses no measured suffix. This yielded 55/1 opening and 95/15 midgame category/timing disagreements; only one eligible opening timing decision existed.

Freeze each challenger before any simulation. Screen on 12 paired suffixes starting at 941301000 + 128i; switch only if the paired mean reaches +0.05 BP and the lower nominal normal 95% limit exceeds zero. Lock all switches, then control every challenger on 32 independent suffixes from 941401000 + 128i, including rejected challengers for diagnostics. Confirmation requires a nominated switch with positive lower control limit. No reranking. Compare aftercards on identical later physical innovations, coalescing equivalent scored successors. For timing, all six current faces have exact integer weight; banking has one deterministic aftercard. Decisions after that score are simulated through seven remaining, then the exact before-roll value is integrated. Cold-check a numerator on each root and panel. Intervals concern these selected decisions and are nominal without adjustment for multiple roots.

From this directory run `bash run_paired_iteration.sh > /tmp/iteration.json` and `cmp /tmp/iteration.json paired-iteration-results.json`.

| Seed | Phase | Incumbent → challenger | Screen Δ BP | Nominated | Control Δ BP (95%) |
|---|---|---|---:|---|---:|
| 941201016 | opening | fours 8 → fives 10 | -0.934 | False | +0.340 [-0.427, +1.107] |
| 941201022 | opening | sixes 24 → choice 28 | -0.717 | False | -0.436 [-1.055, +0.183] |
| 941201005 | opening | hold 5566 → choice 26 | +0.488 | False | +0.253 [+0.046, +0.460] |
| 941201127 | midgame | choice 27 → fullHouse 27 | -0.114 | False | -0.410 [-0.804, -0.016] |
| 941201126 | midgame | fives 10 → fours 4 | -0.053 | False | -0.127 [-0.474, +0.221] |
| 941201087 | midgame | hold 2356 → sixes 12 | -0.226 | False | -0.195 [-0.338, -0.051] |
| 941201078 | midgame | hold 5666 → choice 27 | +0.037 | False | +0.065 [-0.015, +0.144] |

opening, forced: +0.0522 BP per selected decision [-0.2899, +0.3943].

opening, screened: +0.0000 BP per selected decision [+0.0000, +0.0000].

midgame, forced: -0.1667 BP per selected decision [-0.3066, -0.0267].

midgame, screened: +0.0000 BP per selected decision [+0.0000, +0.0000].

Phase intervals use independent within-root control variances and Welch degrees of freedom conditional on these roots.

No switch passed screening. Banking Choice 26 at seed 941201005 was positive in independent control, but had already failed the prespecified screen. Treat it as an exploratory observation. This sample supports no policy change.
