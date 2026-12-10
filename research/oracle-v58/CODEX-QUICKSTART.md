# Balut Oracle v2 cloud quickstart

Use `anders-hess/balut-game`, branch `research/oracle-v58-action-ceilings`, and
[draft PR #3](https://github.com/anders-hess/balut-game/pull/3).
This is research only: do not merge, deploy, migrate, or overwrite the live Oracle.
Start a session from the current research head, and avoid concurrent writes to the
same branch. For parallel experiments, use separate branches.

## Reproduce the baseline

Use a Linux checkout with Bash, Node.js 24, and a C++20-capable GNU compiler
(verified with GCC 14). No npm install, application credentials, database,
network after checkout, or deployment is needed for this benchmark.

From the repo root:

```bash
bash research/oracle-v58/run_model_benchmark.sh > /tmp/oracle-model-replay.json
```

This compiles the solver and regenerates the 768 paired game prefixes from the
same dice streams. Read `summary.opening`, `summary.midgame`, and `summary.both`.
The prefixes use a **common exact four-turn endpoint**, so differences measure
expected final Big Points, not realized scores. The candidate changes scoring
choices only when v1 would already stop. It does not test reroll improvements,
and sharing the tail deliberately does not measure a v2-versus-v1 endgame gain.
The script also checks archived exact short-tail parity accounting separately.
Detailed interpretation: [phase games](afterstate-score-phase-games.md).

For a quick checkout check, append `frozen` to validate and emit the saved
phase result without compiling or simulating. A replay is a regression check,
not independent evidence: these 768 streams are already known.

## Test a model change

1. Decide what should change: which dice to keep, whether to stop, or where to
   score or scratch. Optimize expected **final Big Points**, not points now.
2. First replay the baseline. Then freeze the candidate and test it on fresh,
   disjoint streams with v1 on the same rolls. Record the commit and seeds.
3. Report the paired Big Point difference and uncertainty by phase and decision
   type; distinguish exact action values, sampled estimates, and realized
   scores. Test endgame decisions separately against the exact solver. Do not
   claim improvements for choices a benchmark did not actually exercise.
4. Save the command and findings on the research PR. Improve decision quality
   before tuning runtime.
