import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const here = (name) => new URL('./' + name, import.meta.url);
const result = JSON.parse(readFileSync(process.argv[2] ?? here('compact-paired-results.json')));
assert.equal(result.solverBuild, 'compact');
assert.equal(result.games, 16);
assert.equal(result.seedBase, 597000);
assert.equal(result.stateCap, 100000);
assert.equal(result.timeoutMs, 12000);
assert.equal(result.pairs.length, result.games);
assert.deepEqual(result.pairs.map(({ seed }) => seed),
  Array.from({ length: result.games }, (_, i) => result.seedBase + i));
for (const filename of ['extended-paired-results.json','extended-tail-results.json','deep-paired-results.json',
  'rollout-one-shot-results.json','schedule-phase-results.json']) {
  const prior = JSON.parse(readFileSync(here(filename)));
  const priorSeeds = new Set();
  const collectSeeds = (x) => {
    if (!x || typeof x !== 'object') return;
    if (Number.isInteger(x.seed)) priorSeeds.add(x.seed);
    if (Number.isInteger(x.seedBase) && Number.isInteger(x.games)) {
      for (let i = 0; i < x.games; i++) priorSeeds.add(x.seedBase + i);
    }
    for (const child of Object.values(x)) collectSeeds(child);
  };
  collectSeeds(prior);
  assert(result.pairs.every(({ seed }) => !priorSeeds.has(seed)), filename);
}
for (const n of [8, 9, 10]) {
  const flags = result.pairs.map(({ extraRoutes }) => extraRoutes[n]);
  const route = result.deepRoutes.sparse10[n + ':2'];
  assert.equal(route.exact, flags.filter((s) => s === 'EXACT').length);
  assert.equal(route.stateLimit, flags.filter((s) => s === 'STATE_LIMIT').length);
  assert.equal(route.timeout, flags.filter((s) => s === 'TIMEOUT').length);
  assert.equal(route.exact + route.stateLimit + route.timeout, result.games);
}
for (const [label, report] of Object.entries(result.comparisons)) {
  const [a, b] = label.split('_vs_');
  const scores = result.pairs.map((p) => p[a] - p[b]);
  assert.equal(scores.filter((x) => x > 0).length, report.wins);
  assert.equal(scores.filter((x) => x === 0).length, report.ties);
  assert.equal(scores.filter((x) => x < 0).length, report.losses);
  assert.equal(scores.reduce((x,y) => x+y, 0) / result.games, report.mean);
  for (const [component, mean] of Object.entries(report.realizedMeanDeltas)) {
    assert.equal(result.pairs.reduce((s,p) => s + p.realizedBigPoints[a][component] -
      p.realizedBigPoints[b][component], 0) / result.games, mean);
  }
  assert.equal(Object.values(report.realizedMeanDeltas).reduce((a,b) => a+b, 0), report.mean);
}
for (const arm of ['tail7','sparse10']) {
  for (const phase of ['early','middle']) {
    for (const key of ['decisions','scored','scratches','rerolls']) {
      assert.equal(result.phaseMetrics[arm][phase][key], result.phaseMetrics.v1[phase][key]);
    }
  }
}
console.log('PASS: independent seeds, all 48 budgets, and paired score components reconcile');
