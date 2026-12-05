import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { totalFor } from './bonus-threshold-tradeoff.mjs';
import { fairRollStream, summarize } from './paired-benchmark.mjs';
import { recoverableRoots } from './recoverable-threshold.mjs';
import { actionId } from './rollout-screen.mjs';

const load = path => JSON.parse(readFileSync(path));
const prior = load(new URL('./recoverable-threshold-results.json', import.meta.url));
const design = { seed: 800000, games: 600, labels: 24, paths: 33000000, stride: 2048,
  pairs: 128, adaptiveTurns: 2, minFeasibleDelta: [1, 20] };

export function compare(root, start, n, guide) {
  const sums = Object.fromEntries([...CATEGORIES, 'bonus', 'small'].map(c => [c, 0]));
  const total = [];
  for (let i = 0; i < n; i++) {
    const stream = fairRollStream(start + i);
    const a = totalFor(root.position, root.a.action, stream, guide);
    const b = totalFor(root.position, root.b.action, stream, guide);
    let category = 0;
    for (const c of CATEGORIES) {
      const gain = b.categoryBigPoints[c] - a.categoryBigPoints[c];
      sums[c] += gain;
      category += gain;
    }
    const bonus = b.bonus - a.bonus;
    sums.bonus += bonus;
    sums.small += b.totalSmall - a.totalSmall;
    assert.equal(b.totalBig - a.totalBig, category + bonus);
    total.push(category + bonus);
  }
  return { total: summarize(total), sums, n };
}

export function gate(root) {
  const { actions, denominator } = evaluateFeasibleSchedule({
    ...root.position, adaptiveTurns: design.adaptiveTurns,
  });
  const a = actions.find(x => x.id === root.a.id);
  const b = actions.find(x => x.id === root.b.id);
  assert(a && b);
  const delta = b.lower - a.lower;
  const [num, den] = design.minFeasibleDelta.map(BigInt);
  return { delta: Number(delta) / Number(denominator), pass: delta * den >= num * denominator };
}

function fresh() {
  const hits = recoverableRoots(design.seed, design.games);
  return { hits: hits.length, selected: hits.slice(0, design.labels) };
}

function sumComponent(rows, key) {
  const n = rows.reduce((sum, r) => sum + r.n, 0);
  return rows.reduce((sum, r) => sum + r.sums[key], 0) / n;
}
function aggregate(rows) {
  const fields = [...CATEGORIES, 'bonus', 'small'];
  const average = Object.fromEntries(fields.map(c => [c, sumComponent(rows, c)]));
  return { count: rows.length, average, roots: summarize(rows.map(r => r.total.mean)) };
}
function check({ archive, sample }) {
  assert.deepEqual(archive.map(r => r.seed), prior.rows.map(r => r.seed));
  assert.equal(sample.rows.length, Math.min(design.labels, sample.hits));
  assert.equal(new Set(sample.rows.map(r => r.seed)).size, sample.rows.length);
  for (const [i, row] of archive.entries()) {
    const original = prior.rows[i];
    assert.deepEqual(row.total, original.total);
    assert.equal(row.n, original.n);
    assert.equal(row.sums.bonus / row.n, original.bonus.mean);
    assert.equal(CATEGORIES.reduce((s, c) => s + row.sums[c], 0) / row.n, original.category.mean);
  }
  for (const row of sample.rows) {
    assert.equal(row.n, design.pairs);
    assert.equal(row.gate.pass, row.gate.delta >= design.minFeasibleDelta[0] / design.minFeasibleDelta[1]);
    assert(row.seed >= design.seed && row.seed < design.seed + design.games);
  }
  for (const row of [...archive, ...sample.rows])
    assert.equal((CATEGORIES.reduce((s, c) => s + row.sums[c], 0) + row.sums.bonus) / row.n, row.total.mean);
  const passed = sample.rows.filter(r => r.gate.pass);
  const declined = sample.rows.filter(r => !r.gate.pass);
  return { archive: aggregate(archive), fresh: aggregate(sample.rows),
    accepted: passed.length ? aggregate(passed) : null,
    declined: declined.length ? aggregate(declined) : null };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [mode, ...files] = process.argv.slice(2);
  if (mode === '--archive') {
    console.log(JSON.stringify(prior.rows.map(r => ({
      seed: r.seed, ...compare(r, r.start, r.n),
    }))));
  } else if (mode === '--fresh') {
    const { hits, selected } = fresh();
    const rows = selected.map((r, i) => {
      assert.equal(actionId(recommend(r.position).actions[0]), r.v1);
      const filter = gate(r), result = compare(r, design.paths + i * design.stride, design.pairs);
      if (process.env.ORACLE_PROGRESS) console.error(r.seed, filter.pass, filter.delta, result.total.mean);
      return { seed: r.seed, bank: r.a.id, defer: r.b.id, gate: filter, ...result };
    });
    console.log(JSON.stringify({ hits, rows }));
  } else if (mode === '--merge') {
    const report = { design, archive: load(files[0]), sample: load(files[1]) };
    console.log(JSON.stringify({ ...report, summary: check(report) }, null, 2));
  } else if (mode === '--frozen') {
    const data = load(new URL('./threshold-opportunity-cost-results.json', import.meta.url));
    assert.deepEqual(data.design, design);
    assert.deepEqual(check(data), data.summary);
    const { hits, selected } = fresh();
    assert.equal(data.sample.hits, hits);
    assert.deepEqual(data.sample.rows.map(r => [r.seed, r.bank, r.defer, r.gate]),
      selected.map(r => [r.seed, r.a.id, r.b.id, gate(r)]));
    console.log('PASS: replay attribution, frozen gate, eligible cohort and payoff accounting');
  } else assert.fail('unknown mode');
}
