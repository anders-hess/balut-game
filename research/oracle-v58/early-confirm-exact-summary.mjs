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
const cohorts = [original, replicate];
const report = { original: original.summary, replicate: replicate.summary };
let values = [...oldValues, ...newValues];
if (process.argv.includes('--large')) {
  const large = load('./early-confirm-exact-games-large.json');
  const c = split(large);
  const rule = ({ games, block, ...parameters }) => parameters;
  assert.deepEqual(rule(c.shared), rule(a.shared));
  assert(b.seed + b.shared.games <= c.seed);
  assert(b.middlePaths + b.shared.games * stride <= c.earlyPaths);
  assert(c.earlyPaths + c.shared.games * stride <= c.middlePaths);
  assert(97000000 + 27 * 16 * stride <= c.earlyPaths); // fixed-root follow-up sampling
  report.large = large.summary;
  cohorts.push(large);
  values = values.concat(deltas(large));
}
const sum = f => cohorts.reduce((s, r) => s + f(r.summary), 0);
console.log(JSON.stringify({ ...report, combined: {
  games: values.length,
  changes: sum(x => x.changes),
  nominations: sum(x => x.nominations),
  full: summary(values),
  accounting: Object.fromEntries(Object.keys(original.summary.accounting).map(key =>
    [key, sum(x => x.accounting[key])])),
} }, null, 2));
