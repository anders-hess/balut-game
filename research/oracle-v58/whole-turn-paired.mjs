import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { addTable, exactActionsFromRun, makeDeepSolver } from './deep-paired-benchmark.mjs';
import { realizedDecomposition } from './extended-paired-benchmark.mjs';
import { fairRollStream, play, summarize } from './paired-benchmark.mjs';
import { prepareExactWholeTurn } from './whole-turn-plan.mjs';

export function makeWholeTurnPolicy(common, start, continueTurn) {
  let active;
  return (p) => {
    assert(p.turnsRemaining >= 5 && p.turnsRemaining <= 10);
    if (p.turnsRemaining <= 7) {
      active = undefined;
      return common(p);
    }
    if (p.rollsRemaining === 2) {
      const current = start(p);
      if (current.status !== 'SOLVED_INTEGER') {
        active = undefined;
        return { status: current.status };
      }
      active = { turnsRemaining: p.turnsRemaining, current };
      return exactActionsFromRun(current);
    }
    if (!continueTurn || active?.turnsRemaining !== p.turnsRemaining) return { status: 'SKIPPED' };
    return { status: 'OPTIMAL_SET', moves: active.current.later(p) };
  };
}

const ids = (game, limit = 28) => game.trace.slice(0, limit).map((t) => t.map((x) => x.id));
const keyOf = (p) => JSON.stringify([p.scorecard, p.currentDice, p.rollsRemaining, p.turnsRemaining]);
function successfulCache(fn, status) {
  const cache = new Map();
  return (p) => {
    const key = keyOf(p);
    if (cache.has(key)) return cache.get(key);
    const v = fn(p);
    if (v.status === status) cache.set(key, v);
    return v;
  };
}

export function pairedWholeTurns(commonSolver, startSolver, games, seedBase) {
  assert(Number.isInteger(games) && games >= 1 && games <= 100);
  assert(Number.isInteger(seedBase) && seedBase >= 0 && seedBase + games <= 2 ** 32);
  const started = performance.now();
  const names = ['v1','tail7','firstRoll','wholeTurn'];
  const tables = () => Object.fromEntries(names.map((arm) => [arm, {}]));
  const deepRoutes = tables(), phaseMetrics = tables(), exactComparisons = tables(), planComparisons = tables();
  const pairs = [];
  for (let i = 0; i < games; i++) {
    const seed = seedBase + i;
    const stream = fairRollStream(seed);
    const common = successfulCache(commonSolver, 'EXACT');
    const start = successfulCache(startSolver, 'SOLVED_INTEGER');
    const v1 = play(stream, 'v1');
    const tail7 = play(stream, 'exact-tail', v1.trace, 7, common);
    const firstRoll = play(stream, 'exact-tail', v1.trace, 10, makeWholeTurnPolicy(common, start, false));
    const wholeTurn = play(stream, 'exact-tail', v1.trace, 10, makeWholeTurnPolicy(common, start, true));
    assert.deepEqual(ids(tail7, 21), ids(v1, 21));
    for (const game of [firstRoll, wholeTurn]) assert.deepEqual(ids(game, 18), ids(v1, 18));
    assert.equal(firstRoll.trace[18][0].id, wholeTurn.trace[18][0].id,
      'arm isolation requires the same move on the first shared extended root');
    for (const n of [8, 9, 10]) {
      for (const game of [firstRoll, wholeTurn]) {
        const first = game.deepRoutes[n + ':2'];
        assert.equal(first.exact + first.stateLimit + first.timeout, 1);
        assert(!first.plan && !first.skipped);
        for (const later of [0,1]) {
          const row = game.deepRoutes[n + ':' + later];
          if (!row) continue;
          assert.equal((row.plan ?? 0) + row.skipped, 1);
          assert.equal(row.plan ?? 0, game === wholeTurn ? first.exact : 0);
          assert(!row.exact && !row.stateLimit && !row.timeout);
        }
      }
    }
    const gamesByArm = { v1, tail7, firstRoll, wholeTurn };
    const pair = { seed, scores: {}, byCategory: {}, overridesAfterFirst: 0, plansUsed: 0 };
    for (const [arm, game] of Object.entries(gamesByArm)) {
      pair.scores[arm] = game.totalBig;
      pair.byCategory[arm] = realizedDecomposition(game);
      addTable(deepRoutes[arm], game.deepRoutes);
      addTable(phaseMetrics[arm], game.phases);
      addTable(exactComparisons[arm], game.exactComparisons);
      addTable(planComparisons[arm], game.planComparisons);
    }
    for (const row of Object.values(wholeTurn.planComparisons)) {
      pair.overridesAfterFirst += row.overrides;
      pair.plansUsed += row.decisions;
    }
    if (!pair.overridesAfterFirst && ![...Object.values(firstRoll.deepRoutes), ...Object.values(wholeTurn.deepRoutes)].some((row)=>row.timeout)) {
      assert.deepEqual(ids(firstRoll), ids(wholeTurn));
    }
    pairs.push(pair);
    if (process.env.ORACLE_PROGRESS) console.error('paired-whole', seed, pair.scores, pair.overridesAfterFirst);
  }
  const comparisons = Object.fromEntries([
    ['wholeTurn','firstRoll'], ['wholeTurn','tail7'], ['wholeTurn','v1'],
    ['firstRoll','tail7'], ['tail7','v1'],
  ].map(([a,b]) => {
    const d = pairs.map(({ scores }) => scores[a] - scores[b]);
    return [a + '_vs_' + b, { ...summarize(d), wins: d.filter((v)=>v>0).length,
      ties: d.filter((v)=>v===0).length, losses: d.filter((v)=>v<0).length,
      realizedMeanDeltas: Object.fromEntries(Object.keys(pairs[0].byCategory[a]).map((k) =>
        [k, pairs.reduce((s,p)=>s + p.byCategory[a][k] - p.byCategory[b][k], 0) / games])) }];
  }));
  return { games, seedBase, pairs, comparisons, deepRoutes, phaseMetrics, exactComparisons, planComparisons,
    elapsedMs: Math.round(performance.now()-started) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [legacy, whole, count = '12', seed = '601000', cap = '100000', ms = '12000'] = process.argv.slice(2);
  assert(legacy && whole);
  const stateCap = Number(cap), timeoutMs = Number(ms);
  const result = pairedWholeTurns(makeDeepSolver(legacy, stateCap, timeoutMs),
    (p) => prepareExactWholeTurn(whole, p, stateCap, timeoutMs), Number(count), Number(seed));
  console.log(JSON.stringify({ stateCap, timeoutMs, ...result }, null, 2));
}
