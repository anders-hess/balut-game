import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { fairRollStream, play, summarize } from './paired-benchmark.mjs';

export function schedulePaired(games, seedBase, adaptiveTurns = 1) {
  assert([1, 2].includes(adaptiveTurns));
  assert(Number.isInteger(games) && games >= 1 && games <= 5000);
  assert(Number.isInteger(seedBase) && seedBase >= 0 && seedBase + games <= 2 ** 32);
  const started = performance.now();
  const pairs = [];
  const comparisons = {};
  for (let i = 0; i < games; i++) {
    const seed = seedBase + i;
    const stream = fairRollStream(seed);
    const v1 = play(stream, 'v1');
    const candidate = play(stream, 'mid-experiment', v1.trace, 2, undefined,
      (position) => evaluateFeasibleSchedule({ ...position, adaptiveTurns }));
    const firstNine = (game) => game.trace.slice(0, 9).map((turn) => turn.map(({ id }) => id));
    assert.deepEqual(firstNine(v1), firstNine(candidate));
    assert.equal(candidate.phases.middle.scored, 9);
    assert.equal(candidate.phases.late.exact, 0);
    for (const [key, { decisions, overrides }] of Object.entries(candidate.scheduleComparisons)) {
      const row = comparisons[key] ??= { decisions: 0, overrides: 0 };
      row.decisions += decisions;
      row.overrides += overrides;
    }
    pairs.push({ seed, v1: v1.totalBig, candidate: candidate.totalBig, delta: candidate.totalBig - v1.totalBig });
  }
  const values = pairs.map(({ delta }) => delta);
  return { games, seedBase, adaptiveTurns, delta: summarize(values), wins: values.filter((d) => d > 0).length,
    ties: values.filter((d) => d === 0).length, losses: values.filter((d) => d < 0).length,
    comparisons, elapsedMs: Math.round(performance.now() - started), pairs };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [games = '8', seed = '585000', depth = '1'] = process.argv.slice(2);
  console.log(JSON.stringify(schedulePaired(Number(games), Number(seed), Number(depth)), null, 2));
}
