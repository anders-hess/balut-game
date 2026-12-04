import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { addTable, makeDeepSolver } from './deep-paired-benchmark.mjs';
import { fairRollStream, play, summarize } from './paired-benchmark.mjs';

// Each of turns 8–10 (remaining) gets at most one attempt, on its first roll.
// After a reroll or budget failure use V1 for that decision, never partial Qs.
export function sparseExtension(common, extra) {
  return (position) => {
    assert(position.turnsRemaining >= 5 && position.turnsRemaining <= 10);
    if (position.turnsRemaining <= 7) return common(position);
    return position.rollsRemaining === 2 ? extra(position) : { status: 'SKIPPED' };
  };
}

const traceIds = (game, n = 28) => game.trace.slice(0, n).map((turn) => turn.map(({ id }) => id));

export function realizedDecomposition(game) {
  const values = { ...game.categoryBigPoints, bonus: game.bonus };
  assert(Object.values(values).every(Number.isInteger));
  assert.equal(Object.values(values).reduce((a, b) => a + b, 0), game.totalBig);
  return values;
}

export function compareExtension(games, seedBase, commonSolver, extraSolver) {
  assert(Number.isInteger(games) && games >= 1 && games <= 100);
  assert(Number.isInteger(seedBase) && seedBase >= 0 && seedBase + games <= 2 ** 32);
  const started = performance.now();
  const pairs = [];
  const deepRoutes = { tail7: {}, sparse10: {} };
  const phaseMetrics = { v1: {}, tail7: {}, sparse10: {} };
  const exactComparisons = { tail7: {}, sparse10: {} };
  for (let i = 0; i < games; i++) {
    // Share only successful results on identical states. A time cap is not a
    // state property. Clear this cache between games.
    const cache = new Map();
    const common = (p) => {
      const key = JSON.stringify([p.scorecard, p.currentDice, p.rollsRemaining]);
      if (cache.has(key)) return cache.get(key);
      const solved = commonSolver(p);
      if (solved.status === 'EXACT') cache.set(key, solved);
      return solved;
    };
    const seed = seedBase + i;
    const stream = fairRollStream(seed);
    const v1 = play(stream, 'v1');
    const tail7 = play(stream, 'exact-tail', v1.trace, 7, common);
    const sparse10 = play(stream, 'exact-tail', v1.trace, 10, sparseExtension(common, extraSolver));
    assert.deepEqual(traceIds(tail7, 21), traceIds(v1, 21));
    assert.deepEqual(traceIds(sparse10, 18), traceIds(v1, 18));
    const divergencesFromV1Trace = [10, 9, 8].filter((n) => sparse10.trace[28 - n][0].id !== v1.trace[28 - n][0].id);
    const extraRoutes = Object.fromEntries([10, 9, 8].map((n) => {
      const row = sparse10.deepRoutes[n + ':2'];
      assert(row && row.exact + row.stateLimit + row.timeout === 1 && !row.skipped);
      return [n, row.exact ? 'EXACT' : row.stateLimit ? 'STATE_LIMIT' : 'TIMEOUT'];
    }));
    for (const [key, row] of Object.entries(sparse10.deepRoutes)) {
      if (/^(8|9|10):[01]$/.test(key)) assert(row.skipped === 1 && !row.exact && !row.stateLimit && !row.timeout);
    }
    const routeFailures = (game) => Object.entries(game.deepRoutes).some(([k, row]) =>
      Number(k.split(':')[0]) <= 7 && (row.stateLimit || row.timeout));
    // With no new choices and no resource failures in the common tail, the
    // two policies must have precisely the same game, not just the same score.
    if (!divergencesFromV1Trace.length && !routeFailures(tail7) && !routeFailures(sparse10)) {
      assert.deepEqual(traceIds(sparse10), traceIds(tail7));
    }
    for (const [arm, game] of Object.entries({ tail7, sparse10 })) {
      addTable(deepRoutes[arm], game.deepRoutes);
      addTable(exactComparisons[arm], game.exactComparisons);
    }
    const arms = { v1, tail7, sparse10 };
    for (const [arm, game] of Object.entries(arms)) addTable(phaseMetrics[arm], game.phases);
    const realizedBigPoints = Object.fromEntries(Object.entries(arms).map(([arm, g]) =>
      [arm, realizedDecomposition(g)]));
    pairs.push({ seed, v1: v1.totalBig, tail7: tail7.totalBig, sparse10: sparse10.totalBig,
      divergencesFromV1Trace, extraRoutes, realizedBigPoints });
    if (process.env.ORACLE_PROGRESS) console.error('paired', seed, v1.totalBig, tail7.totalBig, sparse10.totalBig);
  }
  const comparisons = Object.fromEntries([['sparse10', 'tail7'], ['sparse10', 'v1'], ['tail7', 'v1']].map(([a,b]) => {
    const d = pairs.map((p) => p[a] - p[b]);
    const realizedMeanDeltas = Object.fromEntries(Object.keys(pairs[0].realizedBigPoints[a]).map((key) =>
      [key, pairs.reduce((sum, p) => sum + p.realizedBigPoints[a][key] - p.realizedBigPoints[b][key], 0) / games]));
    assert(Math.abs(Object.values(realizedMeanDeltas).reduce((x,y) => x+y, 0) - summarize(d).mean) < 1e-10);
    return [a + '_vs_' + b, { ...summarize(d), realizedMeanDeltas, wins: d.filter((v) => v > 0).length,
      ties: d.filter((v) => v === 0).length, losses: d.filter((v) => v < 0).length }];
  }));
  return { games, seedBase, comparisons, deepRoutes, exactComparisons, phaseMetrics, pairs,
    elapsedMs: Math.round(performance.now() - started) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [legacy, extended, count = '8', seed = '594000', cap = '100000', ms = '12000', solverBuild = 'extended'] = process.argv.slice(2);
  assert(legacy && extended && ['extended', 'compact'].includes(solverBuild));
  const stateCap = Number(cap), timeoutMs = Number(ms);
  const result = compareExtension(Number(count), Number(seed), makeDeepSolver(legacy, stateCap, timeoutMs),
    makeDeepSolver(extended, stateCap, timeoutMs, { maxTurns: 10 }));
  console.log(JSON.stringify({ solverBuild, stateCap, timeoutMs, ...result }, null, 2));
}
