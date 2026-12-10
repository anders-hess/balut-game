import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const [before, after] = process.argv.slice(2);
assert(before && after, 'provide original and accelerated rollout JSON paths');
const old = JSON.parse(readFileSync(before));
const fast = JSON.parse(readFileSync(after));
const phases = Object.keys(old.probes);
assert.deepEqual(phases, Object.keys(fast.probes));
assert.equal(fast.guide, 'fast-v1');
assert.equal(fast.offset, 0);
for (const k of ['games', 'seedBase', 'exactSims', 'otherSims']) assert.equal(old[k], fast[k]);
const summary = Object.fromEntries(phases.map((phase) => {
  const x = old.probes[phase], y = fast.probes[phase];
  for (const k of ['scanned', 'eligible']) assert.equal(x[k], y[k]);
  const strip = (rows) => rows.map(({ ms, ...r }) => r);
  assert.deepEqual(strip(x.selected), strip(y.selected));
  const baselineMs = x.selected.reduce((a, r) => a + r.ms, 0);
  const fastMs = y.selected.reduce((a, r) => a + r.ms, 0);
  return [phase, { positions: y.selected.length,
    identicalPairs: y.selected.reduce((a, r) => a + r.rollout.pairs.length, 0),
    baselineMs, fastMs, speedup: baselineMs / fastMs }];
}));
console.log(JSON.stringify(summary, null, 2));
