import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { actionId, suffixScore } from './rollout-screen.mjs';

const depths = [7, 8, 9, 10];
const opts = { maxTurns: 10 };
export function probesForSeed(seed) {
  const stream = fairRollStream(seed);
  const scorecard = Object.fromEntries(CATEGORIES.map((cat) => [cat, Array(4).fill(null)]));
  const opening = { scorecard, currentDice: stream[0][0], rollsRemaining: 2, turnsRemaining: 28 };
  const checkpoints = new Map(depths.map((depth) => [depth, []]));
  suffixScore(opening, fastV1Guide(opening), stream, fastV1Guide, (p, action) => {
    checkpoints.get(p.turnsRemaining)?.push({ position: p, baseline: actionId(action) });
  });
  return depths.map((remaining) => {
    const choices = checkpoints.get(remaining);
    assert(choices.length > 0);
    const root = choices[Math.min((seed + remaining) % 3, choices.length - 1)];
    assert.equal(actionId(recommend(root.position).actions[0]), root.baseline);
    return { seed, remaining, ...root };
  });
}

function verify({ actions, denominator, states }, root, ref) {
  const exact = Object.values(actions).reduce((a, b) => a > b ? a : b);
  const feasible = evaluateFeasibleSchedule({ ...root.position, adaptiveTurns: 2 });
  assert.equal(denominator, feasible.denominator);
  assert.deepEqual(Object.keys(actions).sort(), feasible.actions.map(({ id }) => id).sort());
  assert(feasible.actions.every(({ id, lower }) => lower <= actions[id]));
  const valid = Object.keys(actions).filter((k) => actions[k] === exact);
  const baseline = actions[root.baseline];
  assert(typeof baseline === 'bigint');
  const label = { legalActions: Object.keys(actions).length,
    denominatorBits: denominator.toString(2).length, best: valid, v1RegretNumerator: (exact - baseline).toString(),
    v1Regret: Number(exact - baseline) / Number(denominator), reference: ref.status };
  if (ref.status === 'SOLVED_INTEGER') {
    assert.equal(ref.denominator, denominator);
    assert.equal(ref.states, states);
    assert.deepEqual(ref.actions, actions);
    label.bitExactOriginalActions = Object.keys(actions).length;
  } else if (ref.status === 'SOLVED_FLOAT64') {
    assert.equal(ref.states, states);
    const error = Math.max(...Object.keys(actions).map((id) =>
      Math.abs(ref.actions[id] - Number(actions[id]) / Number(denominator))));
    assert(error < 1e-10);
    label.maxFloatError = error;
  }
  return label;
}

export function extendedExperiment(extended, legacy, float, games, seedBase,
  cap = 100000, timeout = 18000, retryCap = 400000, retryTimeout = 40000) {
  assert(extended && legacy && float);
  assert(Number.isInteger(games) && games >= 1 && games <= 100);
  assert(Number.isInteger(seedBase) && seedBase >= 0 && seedBase + games <= 2 ** 32);
  assert(Number.isInteger(retryCap) && retryCap > cap);
  const rows = [];
  const retriedDepth = new Set();
  for (let i = 0; i < games; i++) {
    for (const root of probesForSeed(seedBase + i)) {
      const row = { seed: root.seed, remaining: root.remaining,
        dice: root.position.currentDice, rollsRemaining: root.position.rollsRemaining, baseline: root.baseline };
      const primary = nativeProbe(extended, root.position, cap, timeout, opts);
      const short = ({ actions, denominator, ...rest }) => rest;
      row.primary = short(primary);
      let solved = primary;
      let budget = cap, time = timeout;
      if (primary.status === 'STATE_LIMIT' && !retriedDepth.has(root.remaining)) {
        retriedDepth.add(root.remaining);
        budget = retryCap;
        time = retryTimeout;
        solved = nativeProbe(extended, root.position, budget, time, opts);
        row.retry = short(solved);
      }
      if (solved.status === 'SOLVED_INTEGER') {
        const ref = root.remaining === 7
          ? nativeProbe(legacy, root.position, budget, time)
          : nativeProbe(float, root.position, budget, time, opts);
        assert.equal(ref.status, root.remaining === 7 ? 'SOLVED_INTEGER' : 'SOLVED_FLOAT64');
        row.exact = verify(solved, root, ref);
      }
      rows.push(row);
      if (process.env.ORACLE_PROGRESS) console.error('probed', row.seed, row.remaining,
        row.primary.status, row.retry?.status ?? '');
    }
  }
  const summary = Object.fromEntries(depths.map((n) => {
    const g = rows.filter((x) => x.remaining === n);
    const solved = g.filter((x) => x.exact);
    return [n, { positions: g.length, solved: solved.length,
      primarySolved: g.filter((x) => x.primary.status === 'SOLVED_INTEGER').length,
      primaryStateLimit: g.filter((x) => x.primary.status === 'STATE_LIMIT').length,
      primaryTimeout: g.filter((x) => x.primary.status === 'TIMEOUT').length,
      retries: g.filter((x) => x.retry).length,
      legalActionsSolved: solved.reduce((a, x) => a + x.exact.legalActions, 0),
      strictLocalGains: solved.filter((x) => x.exact.v1Regret > 0).length,
      worstV1Regret: solved.length ? Math.max(...solved.map((x) => x.exact.v1Regret)) : null,
      maxSolverMs: solved.length ? Math.max(...solved.map((x) => (x.retry ?? x.primary).solverMs)) : null }];
  }));
  return { games, seedBase, cap, timeout, retryCap, retryTimeout, summary, rows };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [extended, legacy, float, games = '4', seed = '591000'] = process.argv.slice(2);
  console.log(JSON.stringify(extendedExperiment(extended, legacy, float, Number(games), Number(seed)), null, 2));
}
