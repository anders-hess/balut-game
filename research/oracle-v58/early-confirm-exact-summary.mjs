import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { summarize } from './paired-benchmark.mjs';

const load = name => JSON.parse(readFileSync(new URL(name, import.meta.url)));
const original = load('./early-confirm-exact-games-results.json');
const replicate = load('./early-confirm-exact-games-replication.json');
function split(report) {
  const { seed, earlyPaths, middlePaths, ...shared } = report.design;
  return { seed, earlyPaths, middlePaths, shared };
}
const a = split(original), b = split(replicate);
assert.deepEqual(a.shared, b.shared);
const { games, stride } = a.shared;
assert(a.seed + games <= b.seed);
const paths = [a.earlyPaths, a.middlePaths, b.earlyPaths, b.middlePaths];
assert(paths.every((p, i) => i === 0 || paths[i - 1] + games * stride <= p));

function summary(values) {
  const signs = [1, 0, -1].map(s => values.filter(x => Math.sign(x) === s).length);
  return { ...summarize(values), signs };
}

function deltas(report) {
  const { seed, games } = report.design, active = new Map(), nominations = new Set();
  for (const row of report.rows) {
    assert(!nominations.has(row.seed));
    assert(row.seed >= seed && row.seed < seed + games);
    nominations.add(row.seed);
    assert.equal(row.chosen, Boolean(row.result));
    if (row.result) active.set(row.seed, row.result.candidate.points - row.result.control.points);
  }
  assert.equal(report.summary.nominations, nominations.size);
  assert.equal(report.summary.changes, active.size);
  const values = Array.from({ length: games }, (_, i) => active.get(seed + i) ?? 0);
  assert.deepEqual(report.summary.full, summary(values));
  return values;
}
const oldValues = deltas(original), newValues = deltas(replicate);
console.log(JSON.stringify({ original: original.summary, replicate: replicate.summary, combined: {
  games: oldValues.length + newValues.length,
  changes: original.summary.changes + replicate.summary.changes,
  nominations: original.summary.nominations + replicate.summary.nominations,
  full: summary([...oldValues, ...newValues]),
  accounting: Object.fromEntries(Object.keys(original.summary.accounting).map(key =>
    [key, original.summary.accounting[key] + replicate.summary.accounting[key]])),
} }, null, 2));
