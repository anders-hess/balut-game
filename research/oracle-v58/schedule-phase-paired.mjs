import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { fairRollStream, play, summarize } from './paired-benchmark.mjs';

export const inPhase = (remaining, phase) => phase === 'early'
  ? remaining >= 20 && remaining <= 28 : phase === 'middle' && remaining >= 11 && remaining <= 19;

function accumulate(table, comparisons, phase) {
  for (const [k, { decisions, overrides }] of Object.entries(comparisons)) {
    const [remaining, kind] = k.split(':');
    assert(inPhase(Number(remaining), phase));
    assert(['reroll', 'scratch', 'score'].includes(kind));
    const row = table[k] ??= { decisions: 0, overrides: 0 };
    row.decisions += decisions;
    row.overrides += overrides;
  }
}

const compare = (values) => ({
  ...summarize(values), wins: values.filter((d) => d > 0).length,
  ties: values.filter((d) => d === 0).length, losses: values.filter((d) => d < 0).length,
});

function timing(values) {
  const x = values.slice().sort((a, b) => a - b);
  const pct = (p) => Math.round(x[Math.max(0, Math.ceil(p * x.length) - 1)]);
  return { calls: x.length, p50Ms: pct(0.5), p95Ms: pct(0.95), maxMs: pct(1) };
}

export function pairedPhases(games, seedBase) {
  assert(Number.isInteger(games) && games >= 1 && games <= 5000);
  assert(Number.isInteger(seedBase) && seedBase >= 0 && seedBase + games <= 2 ** 32);
  const started = performance.now();
  const phases = ['early', 'middle'];
  const actionComparisons = { early: {}, middle: {} };
  const costs = { early: [], middle: [] };
  const pairs = [];
  for (let i = 0; i < games; i++) {
    const seed = seedBase + i;
    const stream = fairRollStream(seed);
    const v1 = play(stream, 'v1');
    const scores = { seed, v1: v1.totalBig };
    for (const phase of phases) {
      const mode = phase === 'early' ? 'early-experiment' : 'mid-experiment';
      let calls = 0;
      const arm = play(stream, mode, v1.trace, 2, undefined, (position) => {
        assert(inPhase(position.turnsRemaining, phase));
        calls++;
        const t = performance.now();
        const value = evaluateFeasibleSchedule({ ...position, adaptiveTurns: 2 });
        costs[phase].push(performance.now() - t);
        return value;
      });
      const totals = Object.values(arm.scheduleComparisons).reduce((a, r) => a + r.decisions, 0);
      assert.equal(calls, totals);
      assert.equal(calls, arm.phases[phase].decisions);
      assert.equal(arm.phases[phase].scored, 9);
      assert.equal(arm.phases.late.exact, 0);
      if (phase === 'middle') {
        const firstNine = (game) => game.trace.slice(0, 9).map((turn) => turn.map(({ id }) => id));
        assert.deepEqual(firstNine(arm), firstNine(v1));
      }
      accumulate(actionComparisons[phase], arm.scheduleComparisons, phase);
      scores[phase] = arm.totalBig;
    }
    pairs.push(scores);
    if (process.env.ORACLE_PROGRESS) console.error('paired game', i + 1, 'of', games, scores);
  }
  return { games, seedBase, adaptiveTurns: 2,
    comparisons: Object.fromEntries(phases.map((phase) =>
      [phase, compare(pairs.map((entry) => entry[phase] - entry.v1))])),
    actionComparisons, computeTiming: Object.fromEntries(phases.map((phase) => [phase, timing(costs[phase])])),
    elapsedMs: Math.round(performance.now() - started), pairs };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [games = '16', seed = '587000'] = process.argv.slice(2);
  console.log(JSON.stringify(pairedPhases(Number(games), Number(seed)), null, 2));
}
