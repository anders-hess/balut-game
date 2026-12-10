import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { summarize } from './paired-benchmark.mjs';

const load = name => JSON.parse(readFileSync(new URL(name, import.meta.url)));
const original = load('./midgame-confirm-exact-games-results.json');
const replication = load('./midgame-confirm-exact-games-replication.json');
const { seed: a, paths: p, ...base } = original.design;
const { seed: b, paths: q, ...second } = replication.design;
assert.deepEqual(base, second);
assert(a + base.games <= b);
assert(p + base.games * base.stride < q);

function differences(report) {
  const { seed, games } = report.design;
  const changes = new Map(report.rows.filter(r => r.result).map(r =>
    [r.seed, r.result.candidate - r.result.control]));
  assert.equal(changes.size, report.summary.changed);
  const out = Array.from({ length: games }, (_, i) => changes.get(seed + i) ?? 0);
  assert.deepEqual(summarize(out), Object.fromEntries(
    Object.entries(report.summary.full).filter(([k]) => k !== 'signs')));
  return out;
}

const diffs = [...differences(original), ...differences(replication)];
const accounting = Object.fromEntries(Object.keys(original.summary.accounting).map(k =>
  [k, original.summary.accounting[k] + replication.summary.accounting[k]]));
console.log(JSON.stringify({ original: original.summary.full, replication: replication.summary.full,
  combined: { games: diffs.length, changed: original.summary.changed + replication.summary.changed,
    ...summarize(diffs), signs: [1, 0, -1].map(s => diffs.filter(x => Math.sign(x) === s).length),
    accounting } }, null, 2));
