import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { fairRollStream, play, summarize } from './paired-benchmark.mjs';
import { nativeProbe } from './native-tail-probe.mjs';

export function makeDeepSolver(binary, stateCap, timeoutMs, { maxTurns = 7 } = {}) {
  return (position) => {
    const run = nativeProbe(binary, position, stateCap, timeoutMs, { maxTurns });
    if (run.status === 'STATE_LIMIT' || run.status === 'TIMEOUT') return { status: run.status };
    return exactActionsFromRun(run);
  };
}

export function exactActionsFromRun(run) {
  assert.equal(run.status, 'SOLVED_INTEGER');
  const actions = Object.entries(run.actions).map(([id, lower]) => {
    const [, cat, n] = id.split(':');
    if (id.startsWith('score:')) {
      return { id, lower, type: 'SCORE_NOW', category: cat, score: Number(n) };
    }
    assert.match(id, /^hold:[0-5]{6}$/);
    const held = Array.from(cat).flatMap((count, i) => Array(Number(count)).fill(i + 1));
    return { id, lower, type: 'REROLL', held };
  });
  // Match the JS reference tie break when V1 is strictly below several
  // equal maxima. Preserve V1 itself on exact ties.
  actions.sort((a, b) => a.id.localeCompare(b.id));
  return { status: 'EXACT', denominator: run.denominator, actions, states: run.states, solverMs: run.solverMs };
}

export function addTable(target, source) {
  for (const [key, values] of Object.entries(source)) {
    const row = target[key] ??= {};
    for (const [field, n] of Object.entries(values)) {
      row[field] = field.startsWith('max') ? Math.max(row[field] ?? 0, n) : (row[field] ?? 0) + n;
    }
  }
}

export function pairedDeep(binary, games, seedBase, stateCap, timeoutMs) {
  assert(Number.isInteger(games) && games >= 1 && games <= 5000);
  assert(Number.isInteger(seedBase) && seedBase >= 0 && seedBase + games <= 2 ** 32);
  const started = performance.now();
  const deepSolver = makeDeepSolver(binary, stateCap, timeoutMs);
  const pairs = [];
  const metrics = { v1: {}, tail4: {}, tail7: {} };
  const exactComparisons = { tail4: {}, tail7: {} };
  const deepRoutes = {};
  const decisions = (trace, head) => trace.slice(0, head).map((turn) => turn.map(({ id }) => id));
  for (let i = 0; i < games; i++) {
    const seed = seedBase + i;
    const stream = fairRollStream(seed);
    const v1 = play(stream, 'v1');
    const tail4 = play(stream, 'exact-tail', v1.trace, 4);
    const tail7 = play(stream, 'exact-tail', v1.trace, 7, deepSolver);
    assert.deepEqual(decisions(v1.trace, 24), decisions(tail4.trace, 24));
    assert.deepEqual(decisions(v1.trace, 21), decisions(tail7.trace, 21));
    pairs.push({ seed, v1: v1.totalBig, tail4: tail4.totalBig, tail7: tail7.totalBig });
    for (const [arm, game] of Object.entries({ v1, tail4, tail7 })) addTable(metrics[arm], game.phases);
    for (const [arm, game] of Object.entries({ tail4, tail7 })) addTable(exactComparisons[arm], game.exactComparisons);
    addTable(deepRoutes, tail7.deepRoutes);
  }
  const comparisons = Object.fromEntries([['tail4', 'v1'], ['tail7', 'v1'], ['tail7', 'tail4']].map(([a, b]) => {
    const d = pairs.map((p) => p[a] - p[b]);
    return [a + '_vs_' + b, { ...summarize(d), wins: d.filter((v) => v > 0).length,
      ties: d.filter((v) => v === 0).length, losses: d.filter((v) => v < 0).length }];
  }));
  return { games, seedBase, stateCap, timeoutMs, comparisons, metrics, exactComparisons, deepRoutes,
    elapsedMs: Math.round(performance.now() - started), pairs };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [binary, games = '16', seed = '584000', stateCap = '100000', timeoutMs = '12000'] = process.argv.slice(2);
  assert(binary, 'path to integer solver executable required');
  console.log(JSON.stringify(pairedDeep(binary, Number(games), Number(seed), Number(stateCap), Number(timeoutMs)),
    null, 2));
}
