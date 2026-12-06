import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { summarize } from './paired-benchmark.mjs';

const load = name => JSON.parse(readFileSync(new URL(name + '.json', import.meta.url)));
const transfer = load('./opening-whole-turn-exact-tail-results');
const comparison = load('./opening-exact-tail-fit-results');
const replication = load('./opening-exact-tail-fit-replication');
assert.equal(transfer.denominator, comparison.denominator);
assert.equal(comparison.denominator, replication.denominator);
assert.deepEqual(replication.frozen, comparison.frozen);
const fitRule = ({ testSeed, testN, ...rest }) => rest;
assert.deepEqual(fitRule(comparison.design), fitRule(replication.design));
assert.equal(transfer.design.tail, replication.design.tail);
assert.equal(transfer.design.cap, replication.design.cap);
assert.equal(transfer.design.timeoutMs, replication.design.timeoutMs);
assert(transfer.design.seed + transfer.design.n <= comparison.design.testSeed);
assert(comparison.design.testSeed + comparison.design.testN <= replication.design.testSeed);
const number = int => Number(BigInt(int)) / Number(BigInt(replication.denominator));
function checked(rows, seed, n, field) {
  assert.equal(rows.length, n);
  return rows.map((r, i) => { assert.equal(r.seed, seed + i); return number(r[field]); });
}
const t = checked(transfer.rows, transfer.design.seed, transfer.design.n, 'hybrid');
assert.deepEqual(summarize(t), transfer.summary.hybrid);
const c = field => checked(comparison.rows, comparison.design.testSeed, comparison.design.testN, field);
const r = field => checked(replication.rows, replication.design.testSeed, replication.design.testN, field);
for (const field of ['old', 'direct', 'directVsOld']) {
  assert.deepEqual(summarize(c(field)), comparison.summary[field]);
  assert.deepEqual(summarize(r(field)), replication.summary[field]);
}
console.log(JSON.stringify({ replication: replication.summary, exploratoryPooled: {
  old: { n: t.length + c('old').length + r('old').length, ...summarize([...t, ...c('old'), ...r('old')]) },
  direct: { n: c('direct').length + r('direct').length, ...summarize([...c('direct'), ...r('direct')]) },
  directVsOld: { n: c('directVsOld').length + r('directVsOld').length,
    ...summarize([...c('directVsOld'), ...r('directVsOld')]) },
} }, null, 2));
