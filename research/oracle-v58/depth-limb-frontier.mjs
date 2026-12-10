import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nativeProbe } from './native-tail-probe.mjs';

const load = name => JSON.parse(readFileSync(name));
const file = name => load(new URL('./' + name + '.json', import.meta.url));
const prior = file('twelve-turn-frontier-results');
const retry = file('twelve-turn-frontier-retry-results');
const earlier = file('eleven-turn-reroll-frontier-results');
const design = { cap: 1000000, timeoutMs: 120000, maxTurns: 12 };
const strict = retry.rows.find(r => r.result.strictGain);
assert(strict);
const twelve = prior.rows.filter(r => r.result.actions || (r.seed === strict.seed &&
  r.position.rollsRemaining === strict.rollsRemaining));
const eleven = earlier.rows.filter(r => r.lattice.actions);
const roots = [...twelve, ...eleven];
function pack({ actions, denominator, ...meta }) {
  assert(actions);
  return { ...meta, denominator: String(denominator),
    actions: Object.fromEntries(Object.entries(actions).map(([id, q]) => [id, String(q)])) };
}
function equalQ(a, b) {
  for (const k of ['status', 'states', 'denominator', 'actions']) assert.deepEqual(a[k], b[k]);
  return Object.keys(a.actions).length;
}
function report(rows) {
  assert.equal(rows.length, roots.length);
  let pairedActions = 0, before = 0, after = 0;
  for (const [i, row] of rows.entries()) {
    const root = roots[i];
    assert.equal(row.seed, root.seed);
    assert.equal(row.turns, root.position.turnsRemaining);
    assert.equal(row.rolls, root.position.rollsRemaining);
    assert.equal(row.first, i % 2 ? 'adaptive' : 'reference');
    const archive = root.lattice ?? (root.result.actions ? root.result : strict.result);
    equalQ(row.reference, archive);
    pairedActions += equalQ(row.reference, row.adaptive);
    before += row.reference.solverMs; after += row.adaptive.solverMs;
  }
  return { pairedActions, before, after, speedup: before / after,
    adaptiveFaster: rows.filter(r => r.adaptive.solverMs < r.reference.solverMs).length };
}
const seenRetry = new Set(retry.rows.map(r => [r.seed, r.rollsRemaining].join(':')));
const capped = prior.rows.filter(r => !r.result.actions && !seenRetry.has([r.seed, r.position.rollsRemaining].join(':')));
assert.equal(capped.length, 10);
function checkBroader(rows) {
  assert.equal(rows.length, capped.length);
  for (const [i, row] of rows.entries()) {
    const root = capped[i], rolls = root.position.rollsRemaining;
    assert.equal(row.seed, root.seed); assert.equal(row.rolls, rolls); assert.equal(row.v1, root.v1);
    const r = row.result;
    if (!r.actions) {
      assert(['STATE_LIMIT', 'TIMEOUT'].includes(r.status));
      continue;
    }
    assert.equal(r.status, 'SOLVED_INTEGER');
    assert.equal(BigInt(r.denominator), 7776n ** BigInt(33 + rolls));
    assert(r.states > prior.design.budget.cap && r.states <= design.cap);
    assert(root.v1 in r.actions);
  }
  const improvements = rows.filter(r => r.result.actions).map(r => {
    const scores = Object.values(r.result.actions).map(BigInt);
    const best = scores.reduce((a, b) => a > b ? a : b);
    const gap = best - BigInt(r.result.actions[r.v1]);
    return { seed: r.seed, rolls: r.rolls, states: r.result.states, solverMs: r.result.solverMs,
      strict: gap > 0n, regretBP: Number(gap) / Number(r.result.denominator) };
  });
  return { attempted: rows.length, solved: improvements.length, strict: improvements.filter(r => r.strict).length,
    improvements };
}
const strictBroad = () => {
  const prior = file('depth-limb-frontier-retry-results');
  assert.deepEqual(prior.summary, checkBroader(prior.rows));
  const keys = new Set(prior.summary.improvements.filter(r => r.strict).map(r => r.seed + ':' + r.rolls));
  return prior.rows.filter(r => keys.has(r.seed + ':' + r.rolls));
};
function checkReference(rows) {
  const expected = strictBroad();
  assert.equal(rows.length, expected.length);
  return rows.reduce((n, r, i) => {
    assert.equal(r.seed, expected[i].seed); assert.equal(r.rolls, expected[i].rolls);
    return n + equalQ(r.result, expected[i].result);
  }, 0);
}
const upper = { cap: 1500000, timeoutMs: 120000, maxTurns: 12 };
function upperCohort() {
  const broad = file('depth-limb-frontier-retry-results');
  assert.deepEqual(broad.summary, checkBroader(broad.rows));
  const settled = new Set([...retry.rows, ...broad.rows].filter(r => r.result.actions)
    .map(r => r.seed + ':' + (r.rollsRemaining ?? r.rolls)));
  return prior.rows.filter(r => !r.result.actions && !settled.has(r.seed + ':' + r.position.rollsRemaining));
}
function checkUpper(rows) {
  const cohort = upperCohort();
  assert.equal(cohort.length, 9); assert.equal(rows.length, cohort.length);
  const solved = [];
  for (const [i, r] of rows.entries()) {
    const root = cohort[i];
    assert.equal(r.seed, root.seed); assert.equal(r.rolls, root.position.rollsRemaining);
    if (!r.result.actions) {
      assert(['STATE_LIMIT', 'TIMEOUT'].includes(r.result.status));
      continue;
    }
    const { actions, denominator, states, solverMs } = r.result;
    assert.equal(r.result.status, 'SOLVED_INTEGER');
    assert.equal(BigInt(denominator), 7776n ** BigInt(33 + r.rolls));
    assert(states > design.cap && states <= upper.cap);
    const v1 = BigInt(actions[root.v1]);
    const max = Object.values(actions).map(BigInt).reduce((a, b) => a > b ? a : b);
    const best = Object.keys(actions).filter(k => BigInt(actions[k]) === max).sort();
    solved.push({ seed: r.seed, rolls: r.rolls, v1: root.v1, best, states, solverMs,
      regretBP: Number(max - v1) / Number(denominator) });
  }
  return { attempted: rows.length, solved: solved.length, strict: solved.filter(r => r.regretBP > 0).length,
    stateLimit: rows.filter(r => r.result.status === 'STATE_LIMIT').length,
    timeout: rows.filter(r => r.result.status === 'TIMEOUT').length, solvedRows: solved };
}
const upperSolved = () => {
  const prior = file('unit-hold-frontier-retry-results');
  assert.deepEqual(prior.upper, upper);
  assert.deepEqual(prior.summary, checkUpper(prior.rows));
  return prior.rows.map((r, i) => ({ r, i })).filter(({ r }) => r.result.actions);
};
function upperParity(rows) {
  const expected = upperSolved();
  assert.equal(rows.length, expected.length);
  return rows.reduce((n, r, i) => {
    assert.equal(r.seed, expected[i].r.seed); assert.equal(r.rolls, expected[i].r.rolls);
    return n + equalQ(r.result, expected[i].r.result);
  }, 0);
}
const [mode, ...rest] = process.argv.slice(2);
if (mode === '--offsets') console.log(roots.map((_, i) => i).join(' '));
else if (mode === '--upper-reference-offsets') console.log(upperSolved().map(({ i }) => i).join(' '));
else if (mode === '--upper-reference-merge') {
  const rows = rest.map(load);
  console.log(JSON.stringify({ rows, verifiedActions: upperParity(rows) }, null, 2));
} else if (mode === '--upper-reference-frozen') {
  const r = file('unit-hold-frontier-reference-results');
  assert.equal(r.verifiedActions, upperParity(r.rows));
  console.log('PASS: all larger-budget action values match unbatched arithmetic');
}
else if (mode === '--upper-offsets') console.log(upperCohort().map((_, i) => i).join(' '));
else if (mode === '--upper') {
  const root = upperCohort()[Number(rest[1])];
  const result = nativeProbe(rest[0], root.position, upper.cap, upper.timeoutMs,
    { maxTurns: upper.maxTurns, researchLargeStateCap: true });
  const row = { seed: root.seed, rolls: root.position.rollsRemaining, result: result.actions ? pack(result) : result };
  if (process.env.ORACLE_PROGRESS) console.error(row.seed, row.rolls, result.status, result.states);
  console.log(JSON.stringify(row));
} else if (mode === '--upper-merge') {
  const rows = rest.map(load);
  console.log(JSON.stringify({ upper, rows, summary: checkUpper(rows) }, null, 2));
} else if (mode === '--upper-frozen') {
  const r = file('unit-hold-frontier-retry-results');
  assert.deepEqual(r.upper, upper); assert.deepEqual(r.summary, checkUpper(r.rows));
  console.log('PASS: larger budget exact bounds and coverage accounting');
}
else if (mode === '--broad-reference') {
  const rows = strictBroad().map(({ seed, rolls }) => {
    const root = capped.find(r => r.seed === seed && r.position.rollsRemaining === rolls);
    return { seed, rolls, result: pack(nativeProbe(rest[0], root.position, design.cap, design.timeoutMs,
      { maxTurns: design.maxTurns })) };
  });
  const verifiedActions = checkReference(rows);
  console.log(JSON.stringify({ rows, verifiedActions }, null, 2));
} else if (mode === '--broad-reference-frozen') {
  const r = file('depth-limb-frontier-reference-results');
  assert.equal(r.verifiedActions, checkReference(r.rows));
  console.log('PASS: independent full-width enumeration matches all actions on newly improved positions');
}
else if (mode === '--broad-offsets') console.log(capped.map((_, i) => i).filter(i => i % 2 === 0).join(' '));
else if (mode === '--broad') {
  const offset = Number(rest[1]);
  const rows = capped.slice(offset, offset + 2).map(root => {
    const result = nativeProbe(rest[0], root.position, design.cap, design.timeoutMs, { maxTurns: design.maxTurns });
    if (process.env.ORACLE_PROGRESS) console.error(root.seed, root.position.rollsRemaining, result.status, result.states);
    return { seed: root.seed, rolls: root.position.rollsRemaining, v1: root.v1,
      result: result.actions ? pack(result) : result };
  });
  console.log(JSON.stringify(rows));
} else if (mode === '--broad-merge') {
  const rows = rest.flatMap(load);
  console.log(JSON.stringify({ design, rows, summary: checkBroader(rows) }, null, 2));
} else if (mode === '--broad-frozen') {
  const r = file('depth-limb-frontier-retry-results');
  assert.deepEqual(r.design, design); assert.deepEqual(r.summary, checkBroader(r.rows));
  console.log('PASS: remaining capped cohort and exact-action accounting');
} else if (mode === '--unit-frozen') {
  const name = rest[0] === '--checked' ? 'unit-hold-frontier-checked-results' : 'unit-hold-frontier-results';
  const base = file('depth-limb-frontier-results'), candidate = file(name);
  assert.deepEqual(candidate.design, design);
  assert.deepEqual(candidate.summary, report(candidate.rows));
  for (const [i, row] of candidate.rows.entries()) equalQ(row.adaptive, base.rows[i].adaptive);
  console.log('PASS: batched unit-weight hold sums match all frozen numerator and state counts');
} else if (mode === '--checked-frozen') {
  const timing = file('depth-limb-frontier-results'), checked = file('depth-limb-frontier-checked-results');
  assert.deepEqual(checked.design, design); assert.deepEqual(checked.summary, report(checked.rows));
  for (const [i, r] of checked.rows.entries()) equalQ(r.adaptive, timing.rows[i].adaptive);
  console.log('PASS: checked high limbs and all timed action numerators agree');
}
else if (mode === '--merge') {
  const rows = rest.map(load);
  console.log(JSON.stringify({ design, rows, summary: report(rows) }, null, 2));
} else if (mode === '--frozen') {
  const r = file('depth-limb-frontier-results');
  assert.deepEqual(r.design, design); assert.deepEqual(r.summary, report(r.rows));
  console.log('PASS: identical exact numerators, denominators, and visited states');
} else {
  const [optimized, offset] = rest;
  const i = Number(offset), root = roots[i];
  const run = bin => pack(nativeProbe(bin, root.position, design.cap, design.timeoutMs, { maxTurns: design.maxTurns }));
  const first = i % 2 ? 'adaptive' : 'reference';
  const [reference, adaptive] = i % 2 ? (() => { const b = run(optimized); return [run(mode), b]; })() :
    [run(mode), run(optimized)];
  if (process.env.ORACLE_PROGRESS) console.error(root.seed, root.position.turnsRemaining, reference.solverMs, adaptive.solverMs);
  console.log(JSON.stringify({ seed: root.seed, turns: root.position.turnsRemaining,
    rolls: root.position.rollsRemaining, first, reference, adaptive }));
}
