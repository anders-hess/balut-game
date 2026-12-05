import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { performance } from 'node:perf_hooks';
import { cachedV1Guide, fastV1Guide } from './fast-v1-guide.mjs';
import { compareTotals } from './midgame-confirm-runtime.mjs';
import { accept } from './midgame-score-confirm.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { suffixScore } from './rollout-screen.mjs';
import { collect } from './whole-board-score-gate.mjs';

const load = name => JSON.parse(readFileSync(new URL(name, import.meta.url)));
const archive = load('./midgame-confirm-exact-games-results.json');
const fixtureSeeds = load('./midgame-confirm-runtime-results.json').design.fixtureSeeds;
const maxBoards = 256, repeats = 3;
function stats(xs) {
  const values = [...xs].sort((a, b) => a - b);
  const q = p => values[Math.ceil(p * values.length) - 1];
  return { n: xs.length, median: q(0.5), p90: q(0.9), max: values.at(-1) };
}
function rootFor(row) {
  const { design } = archive;
  const [root] = collect('middle', row.seed - design.seed, 1, design.seed);
  assert.equal(root.a.id, row.baseline);
  const b = root.options.find(o => o.id === row.gate.id);
  assert(b);
  return { ...root, b };
}
function replay(root, row, guide) {
  const result = compareTotals(root, row.first, archive.design.selectN, guide);
  assert.deepEqual(result, { n: row.selection.n, total: row.selection.total });
  assert.equal(accept(result), row.chosen);
}
const uncachedMs = [], cachedMs = [], speedups = [];
const relevant = new Set([...fixtureSeeds.accepted, ...fixtureSeeds.rejected]);
const fixtures = archive.rows.filter(row => relevant.has(row.seed)).map(row => [rootFor(row), row]);
assert.equal(fixtures.length, 10);
let checkedActions = 0;
for (const [root, row] of fixtures) {
  const { guide } = cachedV1Guide(maxBoards);
  const dual = position => {
    const expected = fastV1Guide(position), actual = guide(position);
    assert.deepEqual(actual, expected);
    checkedActions++;
    return actual;
  };
  for (let i = 0; i < 16; i++) {
    const dice = fairRollStream(row.first + i);
    for (const { action } of [root.a, root.b]) suffixScore(root.position, action, dice, dual);
  }
  for (let i = 0; i < repeats; i++) {
    const times = {};
    for (const cached of i % 2 ? [false, true] : [true, false]) {
      const start = performance.now();
      replay(root, row, cached ? cachedV1Guide(maxBoards).guide : fastV1Guide);
      times[cached ? 'cached' : 'uncached'] = performance.now() - start;
    }
    uncachedMs.push(times.uncached);
    cachedMs.push(times.cached);
    speedups.push(times.uncached / times.cached);
  }
}
const metrics = { boardHits: 0, boardMisses: 0, basePlans: 0, secondPlans: 0 };
for (const row of archive.rows) {
  const engine = cachedV1Guide(maxBoards);
  replay(rootFor(row), row, engine.guide);
  assert(engine.metrics.maxBoards <= maxBoards);
  for (const k of Object.keys(metrics)) metrics[k] += engine.metrics[k];
}
console.log(JSON.stringify({
  environment: { node: process.version, os: process.platform, arch: process.arch, cpu: cpus()[0]?.model },
  design: { seeds: [...relevant], maxBoards, repeats, selectN: archive.design.selectN },
  equivalence: { checkedActions, nominations: archive.rows.length, accepted: archive.rows.filter(r => r.chosen).length },
  metricTotals: metrics,
  warmMs: { uncached: stats(uncachedMs), cached: stats(cachedMs), pairedSpeedup: stats(speedups) },
}, null, 2));
