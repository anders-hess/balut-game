import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { openingRerollMass, openingMass, openingSuccessor } from './opening-whole-turn.mjs';
import { fairRollStream, summarize } from './paired-benchmark.mjs';
import { suffixScore } from './rollout-screen.mjs';

const load = name => JSON.parse(readFileSync(name));
const file = name => load(new URL('./' + name + '.json', import.meta.url));
const { plan } = file('opening-whole-turn-results');
const design = { seed: 164000000, n: 96, block: 12, tail: 7, cap: 100000, timeoutMs: 12000 };
const previous = file('opening-factorial-exact-tail-results');
assert(previous.design.seed + previous.design.n <= design.seed);
const mass = openingRerollMass(plan.sum);
assert.deepEqual(mass.baseline, plan.baseline);
assert.deepEqual(mass.reroll, previous.mass.roll);
const den = 7776n ** BigInt(design.tail * 3);
const denom = BigInt(openingMass) * den;
const names = ['hold', 'timing', 'reroll'];
const active = plan.ids.flatMap((id, i) => {
  const weights = names.map(name => mass[name][i] - mass.baseline[i]);
  return weights.some(Boolean) ? [{ weights, scorecard: openingSuccessor(id) }] : [];
});
for (const [j] of names.entries()) assert.equal(active.reduce((s, x) => s + x.weights[j], 0), 0);

function block(binary, offset) {
  const { guide } = cachedV1Guide(), memo = new Map();
  return Array.from({ length: design.block }, (_, i) => {
    const seed = design.seed + offset + i, stream = fairRollStream(seed), sums = names.map(() => 0n);
    for (const { scorecard, weights } of active) {
      const root = { scorecard, currentDice: stream[1][0], rollsRemaining: 2, turnsRemaining: 27 };
      let card;
      suffixScore(root, guide(root), stream, guide, p => {
        if (p.turnsRemaining === design.tail && p.rollsRemaining === 2) card = p.scorecard;
      });
      assert(card);
      const key = JSON.stringify(card);
      if (!memo.has(key)) {
        const x = nativeProbe(binary, { scorecard: card, currentDice: [1, 2, 3, 4, 5],
          rollsRemaining: 2, turnsRemaining: design.tail }, design.cap, design.timeoutMs, { beforeRoll: true });
        assert.equal(x.status, 'SOLVED_INTEGER');
        assert.equal(x.turnStart.denominator, den);
        memo.set(key, x.turnStart.numerator);
      }
      const value = memo.get(key);
      for (const [j, w] of weights.entries()) sums[j] += BigInt(w) * value;
    }
    return { seed, gains: sums.map(String) };
  });
}
function check(rows) {
  assert.equal(rows.length, design.n);
  for (const [i, row] of rows.entries()) {
    assert.equal(row.seed, design.seed + i);
    assert.equal(row.gains.length, names.length);
  }
  const stat = f => summarize(rows.map(r => Number(f(r.gains.map(BigInt))) / Number(denom)));
  return { states: active.length, exactValues: active.length * design.n,
    ...Object.fromEntries(names.map((name, j) => [name, stat(values => values[j])])),
    gainOfTimingAfterHold: stat(([h, , z]) => z - h),
    gainOfHoldAfterTiming: stat(([, t, z]) => z - t),
    interaction: stat(([r, s, z]) => z - r - s) };
}
const [mode, ...rest] = process.argv.slice(2);
if (mode === '--merge') {
  const rows = rest.flatMap(load);
  console.log(JSON.stringify({ design, mass, denominator: String(denom), rows, summary: check(rows) }, null, 2));
} else if (mode === '--frozen') {
  const r = file('opening-reroll-factorial-results');
  assert.deepEqual(r.design, design); assert.deepEqual(r.mass, mass);
  assert.equal(r.denominator, String(denom));
  assert.deepEqual(r.summary, check(r.rows));
  console.log('PASS: frozen reroll constraints and exact-tail factorial accounting');
} else {
  console.log(JSON.stringify(block(mode, Number(rest[0]))));
}
