import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { evaluate } from './action-bellman.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { fairRollStream, play } from './paired-benchmark.mjs';
import { calculateScore, getTargetColumn } from '../../src/logic/scoring.js';

// Take one pre-specified decision from each sampled turn and leave roll stage
// varied: alternate between first, second and third *when V1 got that far*.
function sample(seed, trace) {
  let scorecard = Object.fromEntries(CATEGORIES.map((cat) => [cat, Array(4).fill(null)]));
  const roots = [];
  for (let t = 0; t < 28; t++) {
    const turn = trace[t];
    const remaining = 28 - t;
    if (remaining >= 3 && remaining <= 7) {
      const step = Math.min((seed + remaining) % 3, turn.length - 1);
      const { id, dice } = turn[step];
      roots.push({ remaining, seed, v1: id, position: { scorecard, currentDice: dice, rollsRemaining: 2 - step } });
    }
    const last = turn.at(-1);
    assert.equal(last.action.type, 'SCORE_NOW');
    const cat = last.action.category;
    const points = calculateScore(cat, last.dice) ?? 0;
    const row = scorecard[cat].slice();
    const col = getTargetColumn(scorecard, cat, points);
    assert(col >= 0);
    row[col] = points;
    scorecard = { ...scorecard, [cat]: row };
  }
  return roots;
}

function summarize(rows) {
  return Object.fromEntries([3, 4, 5, 6, 7].map((n) => {
    const all = rows.filter(({ remaining }) => remaining === n);
    const solved = all.filter(({ integer }) => integer.status === 'SOLVED_INTEGER');
    return [n, { positions: all.length, solved: solved.length,
      timeout: all.filter(({ integer }) => integer.status === 'TIMEOUT').length,
      stateLimit: all.filter(({ integer }) => integer.status === 'STATE_LIMIT').length,
      actionValues: solved.reduce((sum, r) => sum + r.actionValues, 0),
      strictLocalGains: solved.filter(({ v1Regret }) => v1Regret > 0).length,
      maxLocalGain: solved.length ? Math.max(...solved.map(({ v1Regret }) => v1Regret)) : null,
      maxStates: solved.length ? Math.max(...solved.map(({ integer }) => integer.states)) : null,
      maxSolverMs: solved.length ? Math.round(Math.max(...solved.map(({ integer }) => integer.solverMs))) : null }];
  }));
}

export function experiment(integerBin, floatBin, games, seedBase, stateCap, timeoutMs) {
  assert(integerBin && floatBin);
  assert(Number.isInteger(games) && games >= 1 && games <= 100);
  assert(Number.isInteger(seedBase) && seedBase >= 0 && seedBase + games <= 2 ** 32);
  const rows = [];
  for (let i = 0; i < games; i++) {
    const seed = seedBase + i;
    const trace = play(fairRollStream(seed), 'v1').trace;
    for (const { remaining, position, v1 } of sample(seed, trace)) {
      const { actions, denominator, ...integer } = nativeProbe(integerBin, position, stateCap, timeoutMs);
      const row = { seed, remaining, v1, dice: position.currentDice, rollsRemaining: position.rollsRemaining, integer };
      rows.push(row);
      if (!actions) continue;
      assert.equal(integer.status, 'SOLVED_INTEGER');
      assert(v1 in actions);
      const best = Object.values(actions).reduce((a, b) => a > b ? a : b);
      row.optimal = Object.keys(actions).filter((key) => actions[key] === best);
      row.v1RegretNumerator = (best - actions[v1]).toString();
      row.denominator = denominator.toString();
      row.v1Regret = Number(best - actions[v1]) / Number(denominator);
      row.actionValues = Object.keys(actions).length;
      if (remaining <= 4) {
        const exact = evaluate({ ...position, lookahead: remaining });
        assert.equal(exact.status, 'EXACT');
        assert.equal(exact.denominator, denominator);
        for (const { id, lower } of exact.actions) assert.equal(actions[id], lower, id);
        row.bitExactJsActions = exact.actions.length;
      }
      const float = nativeProbe(floatBin, position, stateCap, timeoutMs);
      assert.equal(float.status, 'SOLVED_FLOAT64');
      assert.equal(integer.states, float.states);
      row.floatMaxError = Math.max(...Object.entries(actions).map(([key, q]) =>
        Math.abs(Number(q) / Number(denominator) - float.actions[key])));
      assert(row.floatMaxError <= 1e-10);
    }
  }
  return { games, seedBase, stateCap, timeoutMs, summary: summarize(rows), rows };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [integer, float, games = '8', seed = '583000', cap = '200000', timeout = '25000'] =
    process.argv.slice(2);
  console.log(JSON.stringify(experiment(integer, float, Number(games),
    Number(seed), Number(cap), Number(timeout)), null, 2));
}
