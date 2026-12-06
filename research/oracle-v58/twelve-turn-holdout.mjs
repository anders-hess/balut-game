import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { actionId, suffixScore } from './rollout-screen.mjs';

const load = name => JSON.parse(readFileSync(name));
const file = name => load(new URL('./' + name + '.json', import.meta.url));
const design = { turns: 12, seed: 184000000, stride: 1000, perStage: 8,
  cap: 1500000, timeoutMs: 120000 };
const stages = [0, 1, 2];
const family = id => id.startsWith('hold:') ? 'hold' : id.endsWith(':0') ? 'scratch' : 'score';
function collect() {
  const prior = file('twelve-turn-frontier-results');
  assert(prior.design.seed + prior.design.seedWindow <= design.seed);
  return stages.flatMap(rolls => {
    const roots = [];
    const start = design.seed + rolls * design.stride;
    for (let seed = start; seed < start + design.stride && roots.length < design.perStage; seed++) {
      const stream = fairRollStream(seed);
      const opening = { turnsRemaining: 28, rollsRemaining: 2, currentDice: stream[0][0],
        scorecard: Object.fromEntries(CATEGORIES.map(c => [c, Array(4).fill(null)])) };
      suffixScore(opening, fastV1Guide(opening), stream, fastV1Guide, (position, action) => {
        if (position.turnsRemaining !== design.turns || position.rollsRemaining !== rolls) return;
        const v1 = actionId(action);
        assert.equal(actionId(recommend(position).actions[0]), v1);
        roots.push({ seed, position, v1 });
      });
    }
    assert.equal(roots.length, design.perStage);
    return roots;
  });
}
const roots = collect();
assert.equal(new Set(roots.map(r => r.seed)).size, roots.length);
const opts = { maxTurns: design.turns, researchLargeStateCap: true };
const referenceTimeoutMs = 240000;
function run(binary, root, timeoutMs = design.timeoutMs) {
  const { actions, denominator, ...meta } = nativeProbe(binary, root.position, design.cap, timeoutMs, opts);
  if (!actions) return meta;
  return { ...meta, denominator: String(denominator),
    actions: Object.fromEntries(Object.entries(actions).map(([id, q]) => [id, String(q)])) };
}
function inspect(root, result) {
  if (!result.actions) {
    assert(['TIMEOUT', 'STATE_LIMIT'].includes(result.status));
    assert(!result.denominator);
    return null;
  }
  assert.equal(result.status, 'SOLVED_INTEGER');
  assert(result.states > 0 && result.states <= design.cap);
  assert.equal(BigInt(result.denominator), 7776n ** BigInt(33 + root.position.rollsRemaining));
  const scores = Object.entries(result.actions).map(([key, n]) => [key, BigInt(n)]);
  const best = scores.map(([, n]) => n).reduce((a, b) => a > b ? a : b);
  const gap = best - BigInt(result.actions[root.v1]);
  assert(gap >= 0n);
  return { best: scores.filter(([, n]) => n === best).map(([id]) => id).sort(),
    strict: gap > 0n, regretBP: Number(gap) / Number(result.denominator) };
}
function report(rows) {
  assert.equal(rows.length, roots.length);
  const stages = {}, families = {}, improvements = [];
  for (const [i, { result, ...row }] of rows.entries()) {
    assert.deepEqual(row, roots[i]);
    const exact = inspect(row, result);
    const count = () => ({ roots: 0, solved: 0, strict: 0, capped: 0, timeout: 0 });
    const counters = [stages[row.position.rollsRemaining] ??= count(), families[family(row.v1)] ??= count()];
    for (const c of counters) {
      c.roots++;
      if (exact) { c.solved++; c.strict += Number(exact.strict); }
      else if (result.status === 'STATE_LIMIT') c.capped++;
      else c.timeout++;
    }
    if (exact?.strict) improvements.push({ seed: row.seed, rollsRemaining: row.position.rollsRemaining,
      dice: row.position.currentDice, v1: row.v1, best: exact.best, regretBP: exact.regretBP });
  }
  return { stages, families, improvements };
}
function frozen() {
  const r = file('twelve-turn-holdout-results');
  assert.deepEqual(r.design, design); assert.deepEqual(r.summary, report(r.rows));
  return r;
}
function strictRoots() {
  const r = frozen(), selected = new Set(r.summary.improvements.map(x => x.seed));
  return r.rows.filter(x => selected.has(x.seed));
}
function verifyReference(rows) {
  const expected = strictRoots();
  assert.equal(rows.length, expected.length);
  return rows.reduce((checked, { seed, result }, i) => {
    const e = expected[i];
    assert.equal(seed, e.seed);
    inspect(e, result);
    for (const k of ['status', 'states', 'denominator', 'actions']) assert.deepEqual(result[k], e.result[k]);
    return checked + Object.keys(result.actions).length;
  }, 0);
}
const [mode, ...rest] = process.argv.slice(2);
if (mode === '--offsets') console.log(roots.map((_, i) => i).join(' '));
else if (mode === '--merge') {
  const rows = rest.map(load);
  console.log(JSON.stringify({ design, rows, summary: report(rows) }, null, 2));
} else if (mode === '--frozen') {
  frozen();
  console.log('PASS: independent legal sample, all action denominators and V1 regret');
} else if (mode === '--reference-offsets') console.log(strictRoots().map((_, i) => i).join(' '));
else if (mode === '--reference') {
  const root = strictRoots()[Number(rest[1])];
  const result = run(rest[0], root, referenceTimeoutMs);
  if (process.env.ORACLE_PROGRESS) console.error(root.seed, result.status, result.solverMs);
  console.log(JSON.stringify({ seed: root.seed, result }));
} else if (mode === '--reference-merge') {
  const rows = rest.map(load);
  console.log(JSON.stringify({ timeoutMs: referenceTimeoutMs, rows, verifiedActions: verifyReference(rows) }, null, 2));
} else if (mode === '--reference-frozen') {
  const r = file('twelve-turn-holdout-reference-results');
  assert.equal(r.timeoutMs, referenceTimeoutMs);
  assert.equal(r.verifiedActions, verifyReference(r.rows));
  console.log('PASS: all newly improved action values match fixed-width direct enumeration');
} else {
  const root = roots[Number(rest[0])];
  const result = run(mode, root);
  if (process.env.ORACLE_PROGRESS) console.error(root.seed, root.position.rollsRemaining, result.status, result.states);
  console.log(JSON.stringify({ ...root, result }));
}
