import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { evaluate } from './action-bellman.mjs';
import { nativeProbe } from './native-tail-probe.mjs';

const [optimized, baseline] = process.argv.slice(2);
assert(optimized && baseline);
const scorecard = Object.fromEntries(CATEGORIES.map((cat) => [cat, Array(4).fill(cat === 'choice' ? 20 : 0)]));
scorecard.fives[0] = null;
scorecard.choice[3] = null;
const position = { scorecard, currentDice: [1, 3, 5, 5, 6], rollsRemaining: 2 };
const fast = nativeProbe(optimized, position, 1000, 10000);
const original = nativeProbe(baseline, position, 1000, 10000);
assert.equal(fast.status, 'SOLVED_FLOAT64');
assert.equal(original.status, 'SOLVED_FLOAT64');
assert.deepEqual(fast.actions, original.actions);
assert.equal(fast.states, original.states);
const exact = evaluate(position);
for (const { id, lower } of exact.actions) {
  assert(Math.abs(fast.actions[id] - Number(lower) / Number(exact.denominator)) < 1e-10);
}
assert.deepEqual(nativeProbe(optimized, position, 1, 10000), { status: 'STATE_LIMIT' });
assert.throws(() => nativeProbe(optimized, position, 0, 10000));
const tmp = mkdtempSync(join(tmpdir(), 'oracle-native-checks-'));
try {
  const script = join(tmp, 'timeout');
  writeFileSync(script, '#!/bin/sh\nexec sleep 2\n', { mode: 0o700 });
  assert.deepEqual(nativeProbe(script, position, 1000, 25), { status: 'TIMEOUT' });
  assert.throws(() => nativeProbe(join(tmp, 'missing'), position, 1000, 10000), /ENOENT/);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
console.log('PASS: native parity, BigInt parity, state cap, timeout, unexpected failure');
