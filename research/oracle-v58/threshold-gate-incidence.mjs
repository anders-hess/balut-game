import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { recoverableRoots } from './recoverable-threshold.mjs';
import { compare, gate } from './threshold-opportunity-cost.mjs';
import { summarize } from './paired-benchmark.mjs';
import { actionId } from './rollout-screen.mjs';

const design = { seed: 810000, blocks: 6, blockSize: 400, paths: 35000000,
  stride: 2048, pairs: 512 };
const load = path => JSON.parse(readFileSync(path));
function run(block) {
  assert(Number.isInteger(block) && block >= 0 && block < design.blocks);
  const hits = recoverableRoots(design.seed + block * design.blockSize, design.blockSize);
  return hits.map(r => {
    assert.equal(actionId(recommend(r.position).actions[0]), r.v1);
    const filter = gate(r);
    const start = design.paths + (r.seed - design.seed) * design.stride;
    const label = filter.pass ? { start, ...compare(r, start, design.pairs) } : null;
    if (filter.pass && process.env.ORACLE_PROGRESS) console.error(r.seed, filter.delta, label.total.mean);
    return { seed: r.seed, turns: r.position.turnsRemaining, baseline: r.a.id,
      challenger: r.b.id, gate: filter, label };
  });
}
function check(rows) {
  const games = design.blocks * design.blockSize;
  const accepted = rows.filter(r => r.label);
  const seen = new Set();
  for (const r of rows) {
    assert(!seen.has(r.seed) && r.seed >= design.seed && r.seed < design.seed + games);
    seen.add(r.seed);
    assert(r.turns >= 15 && r.turns <= 20);
    assert.equal(r.gate.pass, r.gate.delta >= 0.05);
    assert.equal(r.gate.pass, Boolean(r.label));
    if (r.label) {
      const { start, n, sums, total } = r.label;
      assert.equal(start, design.paths + (r.seed - design.seed) * design.stride);
      assert.equal(n, design.pairs);
      assert.equal((CATEGORIES.reduce((s, c) => s + sums[c], 0) + sums.bonus) / n, total.mean);
    }
  }
  const lookup = new Map(accepted.map(r => [r.seed, r.label.total.mean]));
  return { games, pattern: rows.length, accepted: accepted.length,
    positive: accepted.filter(r => r.label.total.mean > 0).length,
    negative: accepted.filter(r => r.label.total.mean < 0).length,
    conditional: accepted.length ? summarize(accepted.map(r => r.label.total.mean)) : null,
    allPrefixes: summarize(Array.from({ length: games }, (_, i) => lookup.get(design.seed + i) ?? 0)) };
}
const [mode, ...rest] = process.argv.slice(2);
if (mode === '--merge') {
  assert.equal(rest.length, design.blocks);
  const rows = rest.flatMap(load);
  console.log(JSON.stringify({ design, rows, summary: check(rows) }, null, 2));
} else if (mode === '--frozen') {
  const data = load(new URL('./threshold-gate-incidence-results.json', import.meta.url));
  assert.deepEqual(data.design, design);
  assert.deepEqual(data.summary, check(data.rows));
  const indices = [0, design.blocks - 1];
  for (const b of indices) {
    const start = design.seed + b * design.blockSize;
    const roots = recoverableRoots(start, design.blockSize);
    const rows = data.rows.filter(r => r.seed >= start && r.seed < start + design.blockSize);
    assert.deepEqual(rows.map(r => [r.seed, r.baseline, r.challenger, r.gate]),
      roots.map(r => [r.seed, r.a.id, r.b.id, gate(r)]));
  }
  console.log('PASS: new seed blocks, exact gate reuse, disjoint paths and prefix accounting');
} else {
  console.log(JSON.stringify(run(Number(mode))));
}
