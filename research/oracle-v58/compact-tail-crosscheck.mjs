import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nativeProbe } from './native-tail-probe.mjs';

const [old, compact, results = 'compact-tail-results.json'] = process.argv.slice(2);
assert(old && compact);
const fixture = JSON.parse(readFileSync(results));
const row = fixture.rows.find(({ newlySolved }) => newlySolved);
assert(row, 'cross-check needs at least one newly solved root');
const config = { maxTurns: 10 };
const cap = 400000, timeoutMs = 40000;
const original = nativeProbe(old, row.position, cap, timeoutMs, config);
const quotient = nativeProbe(compact, row.position, fixture.stateCap, fixture.timeoutMs, config);
assert.equal(original.status, 'SOLVED_INTEGER');
assert.equal(quotient.status, 'SOLVED_INTEGER');
assert(original.states > fixture.stateCap);
assert.equal(quotient.states, row.compact.states);
assert.equal(original.denominator, quotient.denominator);
assert.deepEqual(original.actions, quotient.actions);
console.log(JSON.stringify({ seed: row.seed, remaining: row.remaining,
  originalCap: cap, originalTimeoutMs: timeoutMs, originalStates: original.states,
  compactStates: quotient.states, exactParityActions: Object.keys(original.actions).length }, null, 2));
