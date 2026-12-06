import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { fitExactOpening, openingMass, openingSuccessor } from './opening-whole-turn.mjs';
import { fairRollStream, summarize } from './paired-benchmark.mjs';
import { suffixScore } from './rollout-screen.mjs';

const load = name => JSON.parse(readFileSync(name));
const { plan: earlier } = load(new URL('./opening-whole-turn-results.json', import.meta.url));
const previousTransfer = load(new URL('./opening-whole-turn-exact-tail-results.json', import.meta.url));
const replication = process.env.ORACLE_OPENING_REPLICATION === '1';
const design = { trainSeed: 148000000, trainN: 64,
  testSeed: replication ? 153000000 : 150000000, testN: replication ? 320 : 96,
  tail: 7, cap: 100000, timeoutMs: 12000, workers: 8 };
assert(previousTransfer.design.seed + previousTransfer.design.n <= design.trainSeed);
assert(design.trainSeed + design.trainN <= design.testSeed);
const earlierFitURL = new URL('./opening-exact-tail-fit-results.json', import.meta.url);
if (replication) {
  const prior = load(earlierFitURL);
  assert(prior.design.testSeed + prior.design.testN <= design.testSeed);
  const omitTest = ({ testSeed, testN, ...rest }) => rest;
  assert.deepEqual(omitTest(prior.design), omitTest(design));
}
const tailDenominator = 7776n ** BigInt(design.tail * 3);
const denominator = BigInt(openingMass) * tailDenominator;
const states = earlier.ids.map(id => openingSuccessor(id));

function visit(binary, seed, n, indices, summarizeRow) {
  const { guide } = cachedV1Guide();
  const memo = new Map();
  return Array.from({ length: n }, (_, j) => {
    const path = seed + j, stream = fairRollStream(path);
    const values = indices.map(i => {
      const start = { scorecard: states[i], currentDice: stream[1][0], rollsRemaining: 2, turnsRemaining: 27 };
      let card;
      suffixScore(start, guide(start), stream, guide, p => {
        if (p.turnsRemaining === design.tail && p.rollsRemaining === 2) card = p.scorecard;
      });
      assert(card);
      const key = JSON.stringify(card);
      if (!memo.has(key)) {
        const x = nativeProbe(binary, { scorecard: card, currentDice: [1, 2, 3, 4, 5],
          rollsRemaining: 2, turnsRemaining: design.tail }, design.cap, design.timeoutMs, { beforeRoll: true });
        assert.equal(x.status, 'SOLVED_INTEGER');
        assert.equal(x.turnStart.denominator, tailDenominator);
        memo.set(key, x.turnStart.numerator);
      }
      return memo.get(key);
    });
    return summarizeRow(path, values);
  });
}
function checks(rows, seed, n) {
  assert.equal(rows.length, n);
  for (const [i, row] of rows.entries()) assert.equal(row.seed, seed + i);
}
function freeze(rows) {
  checks(rows, design.trainSeed, design.trainN);
  const values = Array(states.length).fill(0n);
  for (const r of rows) {
    assert.equal(r.values.length, states.length);
    for (const [i, value] of r.values.entries()) values[i] += BigInt(value);
  }
  const plan = fitExactOpening(values);
  assert.deepEqual(plan.ids, earlier.ids); assert.deepEqual(plan.baseline, earlier.baseline);
  return { plan, trained: design.trainN * states.length, sums: values.map(String) };
}
function indicesFor(frozen) {
  return states.flatMap((_, i) => frozen.plan.candidate[i] !== earlier.baseline[i] ||
      earlier.candidate[i] !== earlier.baseline[i] ? [i] : []);
}
function evaluate(frozen, rows) {
  checks(rows, design.testSeed, design.testN);
  const indices = indicesFor(frozen);
  for (const r of rows) {
    assert.equal(r.states, indices.length);
    assert.equal(BigInt(r.direct) - BigInt(r.old), BigInt(r.directVsOld));
  }
  const stats = field => summarize(rows.map(r => Number(BigInt(r[field])) / Number(denominator)));
  return { trained: frozen.trained, tested: indices.length * rows.length, active: indices.length,
    trainGain: Number(BigInt(frozen.plan.gains)) / Number(denominator * BigInt(design.trainN)),
    direct: stats('direct'), old: stats('old'), directVsOld: stats('directVsOld') };
}
const [mode, ...rest] = process.argv.slice(2);
if (mode === '--archived-plan') {
  assert(replication);
  const { frozen } = load(earlierFitURL);
  assert.deepEqual(frozen.plan, fitExactOpening(frozen.sums.map(BigInt)));
  console.log(JSON.stringify(frozen));
} else if (mode === '--train') {
  const rows = visit(rest[0], design.trainSeed + Number(rest[1]), design.trainN / design.workers,
    states.map((_, i) => i), (seed, values) => ({ seed, values: values.map(String) }));
  console.log(JSON.stringify(rows));
} else if (mode === '--freeze') {
  console.log(JSON.stringify(freeze(rest.flatMap(load))));
} else if (mode === '--test') {
  const frozen = load(rest[0]), indices = indicesFor(frozen);
  const rows = visit(rest[1], design.testSeed + Number(rest[2]), design.testN / design.workers,
    indices, (seed, values) => {
      const signed = policy => values.reduce((s, value, j) => {
        const i = indices[j];
        return s + BigInt(policy[i] - earlier.baseline[i]) * value;
      }, 0n);
      const direct = signed(frozen.plan.candidate), old = signed(earlier.candidate);
      return { seed, states: values.length, direct: String(direct), old: String(old), directVsOld: String(direct - old) };
    });
  console.log(JSON.stringify(rows));
} else if (mode === '--merge') {
  const frozen = load(rest[0]), rows = rest.slice(1).flatMap(load);
  console.log(JSON.stringify({ design, denominator: String(denominator), frozen, rows,
    summary: evaluate(frozen, rows) }, null, 2));
} else if (mode === '--frozen') {
  const r = load(replication ? new URL('./opening-exact-tail-fit-replication.json', import.meta.url) : earlierFitURL);
  assert.deepEqual(r.design, design); assert.equal(r.denominator, String(denominator));
  assert.deepEqual(r.frozen.plan, fitExactOpening(r.frozen.sums.map(BigInt)));
  if (replication) assert.deepEqual(r.frozen, load(earlierFitURL).frozen);
  assert.deepEqual(r.summary, evaluate(r.frozen, r.rows));
  console.log('PASS: exact-numerator opening fit, frozen policy and independent exact-tail replay');
}
