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
const design = { turns: 12, seed: 176000000, perStage: 6, seedWindow: 100,
  stages: [0, 1, 2], budget: { cap: 500000, timeoutMs: 60000 } };
const fixtures = file('eleven-turn-reroll-budget-results');
const controls = fixtures.rows.filter(r => r.retry.actions && (r.retry.regretBP > 0 || r.priorStatus === 'SOLVED_INTEGER'));
const originals = file('eleven-turn-reroll-frontier-results');
assert.equal(controls.length, 3);
const parityRoots = controls.map(r => {
  const x = originals.rows.find(p => p.seed === r.seed);
  return { seed: x.seed, position: x.position, v1: x.v1, check: r.retry };
});

function collect() {
  const stages = new Map(design.stages.map(n => [n, []]));
  for (let seed = design.seed; seed < design.seed + design.seedWindow &&
      [...stages.values()].some(xs => xs.length < design.perStage); seed++) {
    const stream = fairRollStream(seed);
    const opening = { turnsRemaining: 28, rollsRemaining: 2, currentDice: stream[0][0],
      scorecard: Object.fromEntries(CATEGORIES.map(c => [c, Array(4).fill(null)])) };
    suffixScore(opening, fastV1Guide(opening), stream, fastV1Guide, (position, action) => {
      if (position.turnsRemaining !== design.turns) return;
      const group = stages.get(position.rollsRemaining);
      if (group.length >= design.perStage) return;
      const v1 = actionId(action);
      assert.equal(actionId(recommend(position).actions[0]), v1);
      group.push({ seed, position, v1 });
    });
  }
  for (const stage of stages.values()) assert.equal(stage.length, design.perStage);
  return [...stages.values()].flat();
}
const roots = collect();
function pack({ actions, denominator, ...meta }, v1) {
  if (!actions) return meta;
  assert.equal(typeof actions[v1], 'bigint');
  const best = Object.values(actions).reduce((a, b) => a > b ? a : b);
  return { ...meta, denominator: String(denominator),
    actions: Object.fromEntries(Object.entries(actions).map(([id, q]) => [id, String(q)])),
    best: Object.keys(actions).filter(id => actions[id] === best).sort(),
    strictGain: best > actions[v1], regretBP: Number(best - actions[v1]) / Number(denominator) };
}
function inspect(root, result, turns, cap = design.budget.cap) {
  if (result.status !== 'SOLVED_INTEGER') {
    assert(['TIMEOUT', 'STATE_LIMIT'].includes(result.status));
    assert(!result.actions && !result.denominator);
    return;
  }
  const denominator = BigInt(result.denominator);
  assert.equal(denominator, 7776n ** BigInt(3 * (turns - 1) + root.position.rollsRemaining));
  assert(result.states > 0 && result.states <= cap);
  const recomputed = pack({ denominator, actions: Object.fromEntries(
    Object.entries(result.actions).map(([id, q]) => [id, BigInt(q)])) }, root.v1);
  for (const k of ['best', 'strictGain', 'regretBP']) assert.deepEqual(result[k], recomputed[k]);
}
function report(rows, parity) {
  assert.equal(rows.length, roots.length);
  for (const [i, { result, ...row }] of rows.entries()) {
    assert.deepEqual(row, roots[i]);
    inspect(row, result, 12);
  }
  assert.equal(parity.length, parityRoots.length);
  for (const [i, { result, seed }] of parity.entries()) {
    const root = parityRoots[i];
    assert.equal(seed, root.seed);
    assert.equal(result.status, 'SOLVED_INTEGER');
    inspect(root, result, 11);
    for (const k of ['denominator', 'actions', 'best', 'regretBP', 'states']) assert.deepEqual(result[k], root.check[k]);
  }
  return {
    stages: Object.fromEntries(design.stages.map(stage => {
      const current = rows.filter(r => r.position.rollsRemaining === stage).map(r => r.result);
      const solved = current.filter(x => x.actions);
      return [stage, { roots: current.length, solved: solved.length, strictGains: solved.filter(x => x.strictGain).length,
        stateLimit: current.filter(x => x.status === 'STATE_LIMIT').length,
        timeout: current.filter(x => x.status === 'TIMEOUT').length,
        maxRegretBP: solved.length ? Math.max(...solved.map(x => x.regretBP)) : null }];
    })),
    parityActions: parity.reduce((s, row) => s + Object.keys(row.result.actions).length, 0),
  };
}
const retryBudget = { cap: 1000000, timeoutMs: 120000 };
function retryCohort() {
  const prior = file('twelve-turn-frontier-results');
  assert.deepEqual(prior.design, design);
  assert.deepEqual(prior.summary, report(prior.rows, prior.parity));
  // Try both reroll stages on the cards for which at least one score-only
  // solve finished. Add the first score-only cap and its first-roll root.
  const cards = new Set(prior.rows.filter(r => r.position.rollsRemaining === 0 && r.result.actions).map(r => r.seed));
  const firstCap = prior.rows.find(r => r.position.rollsRemaining === 0 && r.result.status === 'STATE_LIMIT').seed;
  return prior.rows.filter(r => r.result.status === 'STATE_LIMIT' &&
    (cards.has(r.seed) || (r.seed === firstCap && r.position.rollsRemaining !== 1)));
}
function retryReport(rows) {
  const cohort = retryCohort();
  assert.equal(rows.length, cohort.length);
  for (const [i, row] of rows.entries()) {
    const root = cohort[i];
    assert.equal(row.seed, root.seed);
    assert.equal(row.rollsRemaining, root.position.rollsRemaining);
    inspect(root, row.result, 12, retryBudget.cap);
    if (row.result.actions) assert(row.result.states > design.budget.cap);
  }
  return { solved: rows.filter(r => r.result.actions).length,
    strictGains: rows.filter(r => r.result.strictGain).length };
}
function referenceCheck(rows) {
  const prior = file('twelve-turn-frontier-retry-results');
  assert.deepEqual(prior.summary, retryReport(prior.rows));
  const cohort = retryCohort();
  const expected = prior.rows.filter(r => r.result.strictGain);
  assert(expected.length > 0);
  assert.equal(rows.length, expected.length);
  for (const [i, row] of rows.entries()) {
    const { seed, rollsRemaining, result } = expected[i];
    assert.equal(row.seed, seed);
    assert.equal(row.rollsRemaining, rollsRemaining);
    const root = cohort.find(r => r.seed === seed && r.position.rollsRemaining === rollsRemaining);
    inspect(root, row.reference, 12, retryBudget.cap);
    for (const k of ['status', 'states', 'denominator', 'actions', 'best', 'strictGain', 'regretBP'])
      assert.deepEqual(row.reference[k], result[k]);
  }
  return rows.reduce((sum, r) => sum + Object.keys(r.reference.actions).length, 0);
}
const [mode, ...rest] = process.argv.slice(2);
if (mode === '--merge') {
  const [parityPath, ...paths] = rest;
  const parity = load(parityPath), rows = paths.flatMap(load);
  console.log(JSON.stringify({ design, rows, parity, summary: report(rows, parity) }, null, 2));
} else if (mode === '--retry-merge') {
  const rows = rest.map(load);
  console.log(JSON.stringify({ budget: retryBudget, rows, summary: retryReport(rows) }, null, 2));
} else if (mode === '--retry-offsets') {
  console.log(retryCohort().map((_, i) => i).join(' '));
} else if (mode === '--retry') {
  const root = retryCohort()[Number(rest[1])];
  const result = pack(nativeProbe(rest[0], root.position, retryBudget.cap,
    retryBudget.timeoutMs, { maxTurns: 12 }), root.v1);
  if (process.env.ORACLE_PROGRESS) console.error(root.seed, root.position.rollsRemaining, result.status, result.regretBP);
  console.log(JSON.stringify({ seed: root.seed, rollsRemaining: root.position.rollsRemaining, result }));
} else if (mode === '--reference') {
  const cohort = retryCohort();
  const prior = file('twelve-turn-frontier-retry-results');
  const rows = prior.rows.filter(r => r.result.strictGain).map(({ seed, rollsRemaining }) => {
    const root = cohort.find(r => r.seed === seed && r.position.rollsRemaining === rollsRemaining);
    const reference = pack(nativeProbe(rest[0], root.position, retryBudget.cap,
      retryBudget.timeoutMs, { maxTurns: 12 }), root.v1);
    return { seed, rollsRemaining, reference };
  });
  const verifiedActions = referenceCheck(rows);
  console.log(JSON.stringify({ rows, verifiedActions }, null, 2));
} else if (mode === '--reference-frozen') {
  const r = file('twelve-turn-frontier-reference-results');
  assert.equal(r.verifiedActions, referenceCheck(r.rows));
  console.log('PASS: 12-turn lattice and direct hold enumeration agree on every action');
} else if (mode === '--retry-frozen') {
  const r = file('twelve-turn-frontier-retry-results');
  assert.deepEqual(r.budget, retryBudget); assert.deepEqual(r.summary, retryReport(r.rows));
  console.log('PASS: selected retry cohort and exact/capped accounting');
} else if (mode === '--frozen') {
  const r = file('twelve-turn-frontier-results');
  assert.deepEqual(r.design, design); assert.deepEqual(r.summary, report(r.rows, r.parity));
  console.log('PASS: frozen legal sample, exact denominator and regret, budget and 11-turn parity');
} else {
  const run = (binary, root, maxTurns) => pack(nativeProbe(binary, root.position,
    design.budget.cap, design.budget.timeoutMs, { maxTurns }), root.v1);
  if (mode === '--parity') {
    console.log(JSON.stringify(parityRoots.map(root => ({ seed: root.seed, result: run(rest[0], root, 11) }))));
  } else {
    const offset = Number(rest[0]);
    assert(Number.isInteger(offset) && offset >= 0 && offset < roots.length);
    console.log(JSON.stringify(roots.slice(offset, offset + 3).map(root => {
      const result = run(mode, root, 12);
      if (process.env.ORACLE_PROGRESS) console.error(root.seed, root.position.rollsRemaining, result.status, result.regretBP);
      return { ...root, result };
    })));
  }
}
