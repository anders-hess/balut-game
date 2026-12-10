import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { openingMass, openingSuccessor } from './opening-whole-turn.mjs';
import { fairRollStream, summarize } from './paired-benchmark.mjs';
import { suffixScore } from './rollout-screen.mjs';

const load = name => JSON.parse(readFileSync(name));
const { plan } = load(new URL('./opening-whole-turn-results.json', import.meta.url));
const design = { seed: 145000000, n: 128, block: 16, tail: 7, cap: 100000, timeoutMs: 12000 };
assert(plan.design.testSeed + plan.design.testN <= design.seed);
const base = BigInt(openingMass);
const tailDenominator = 7776n ** BigInt(design.tail * 3);
const denominator = base * tailDenominator;
const active = plan.ids.flatMap((id, i) => {
  const weight = plan.candidate[i] - plan.baseline[i];
  assert.equal(weight, plan.signed[i]);
  return weight === 0 ? [] : [{ id, weight, scorecard: openingSuccessor(id) }];
});
assert.equal(active.length, 47);
assert.equal(active.reduce((sum, { weight }) => sum + weight, 0), 0);
for (const key of ['candidate', 'baseline']) assert.equal(plan[key].reduce((s, w) => s + w, 0), openingMass);

function block(binary, offset) {
  const memo = new Map(), { guide } = cachedV1Guide();
  return Array.from({ length: design.block }, (_, i) => {
    const seed = design.seed + offset + i, stream = fairRollStream(seed);
    const statuses = {};
    let sampled = 0, hybrid = 0n;
    for (const { scorecard, weight } of active) {
      const start = { scorecard, currentDice: stream[1][0], rollsRemaining: 2, turnsRemaining: 27 };
      let card;
      const final = suffixScore(start, guide(start), stream, guide, p => {
        if (p.turnsRemaining === design.tail && p.rollsRemaining === 2) card = p.scorecard;
      });
      assert(card);
      sampled += weight * final;
      const key = JSON.stringify(card);
      if (!memo.has(key)) {
        const x = nativeProbe(binary, { scorecard: card, currentDice: [1, 2, 3, 4, 5],
          rollsRemaining: 2, turnsRemaining: design.tail }, design.cap, design.timeoutMs, { beforeRoll: true });
        if (x.turnStart) assert.equal(x.turnStart.denominator, tailDenominator);
        memo.set(key, { status: x.status, value: x.turnStart?.numerator });
      }
      const { status, value } = memo.get(key);
      statuses[status] = (statuses[status] ?? 0) + 1;
      if (value !== undefined) hybrid += BigInt(weight) * value;
    }
    return { seed, sampled, statuses, hybrid: statuses.SOLVED_INTEGER === active.length ? String(hybrid) : null };
  });
}
function verify(rows) {
  assert.equal(rows.length, design.n);
  for (const [i, row] of rows.entries()) {
    assert.equal(row.seed, design.seed + i);
    assert(Number.isSafeInteger(row.sampled));
    assert(Object.keys(row.statuses).every(k => ['SOLVED_INTEGER', 'STATE_LIMIT', 'TIMEOUT'].includes(k)));
    assert.equal(Object.values(row.statuses).reduce((a, b) => a + b, 0), active.length);
    assert.equal(row.hybrid !== null, row.statuses.SOLVED_INTEGER === active.length);
  }
  const done = rows.filter(r => r.hybrid !== null);
  const v1 = summarize(rows.map(r => r.sampled / openingMass));
  const hybrid = done.length === rows.length ?
    summarize(rows.map(r => Number(BigInt(r.hybrid)) / Number(denominator))) : null;
  const hybridMinusV1 = hybrid ? summarize(rows.map(r =>
    Number(BigInt(r.hybrid)) / Number(denominator) - r.sampled / openingMass)) : null;
  return { active: active.length, complete: done.length, solves: rows.reduce((s, r) =>
    s + (r.statuses.SOLVED_INTEGER ?? 0), 0), required: active.length * design.n, v1, hybrid, hybridMinusV1 };
}
const [mode, ...rest] = process.argv.slice(2);
if (mode === '--merge') {
  const rows = rest.flatMap(load);
  console.log(JSON.stringify({ design, denominator: String(denominator), rows, summary: verify(rows) }, null, 2));
} else if (mode === '--frozen') {
  const r = load(new URL('./opening-whole-turn-exact-tail-results.json', import.meta.url));
  assert.deepEqual(r.design, design); assert.equal(r.denominator, String(denominator));
  assert.deepEqual(r.summary, verify(r.rows));
  console.log('PASS: frozen opening distribution, untouched paired prefixes and exact tail accounting');
} else {
  console.log(JSON.stringify(block(mode, Number(rest[0]))));
}
