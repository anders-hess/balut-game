import assert from 'node:assert/strict';
import { makeDeepSolver } from './deep-paired-benchmark.mjs';
import { fairRollStream, play } from './paired-benchmark.mjs';

const [native] = process.argv.slice(2);
assert(native);
const stream = fairRollStream(584000);
const v1 = play(stream, 'v1');
const shallow = play(stream, 'exact-tail', v1.trace, 4);
const capped = play(stream, 'exact-tail', v1.trace, 7, makeDeepSolver(native, 1, 12000));
const timeout = play(stream, 'exact-tail', v1.trace, 7, () => ({ status: 'TIMEOUT' }));
const chosen = (game) => game.trace.map((turn) => turn.map(({ id }) => id));
assert.deepEqual(chosen(capped), chosen(shallow));
assert.deepEqual(chosen(timeout), chosen(shallow));
for (const [run, field] of [[capped, 'stateLimit'], [timeout, 'timeout']]) {
  const routes = Object.values(run.deepRoutes);
  const fallbacks = routes.reduce((sum, row) => sum + row[field], 0);
  assert(fallbacks >= 3);
  assert(routes.every((row) => row.exact === 0));
  assert.equal(run.phases.late.exact, shallow.phases.late.exact);
  assert.equal(run.totalBig, shallow.totalBig);
}
assert.throws(() => play(stream, 'exact-tail', v1.trace, 7));
assert.throws(() => play(stream, 'exact-tail', v1.trace, 7, () => ({ status: 'BROKEN' })));
console.log('PASS: natural solver caps and injected timeouts fall back to unchanged V1 before four turns');
