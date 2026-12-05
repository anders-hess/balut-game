import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { actionId, suffixScore } from './rollout-screen.mjs';
import { BUDGET } from './constant-stop-frontier.mjs';

const design = { turnsRemaining: 11, perRoll: 4, seedStarts: { 1: 751000, 2: 750000 },
  seedWindow: 100, budget: BUDGET };

function collect() {
  const roots = [];
  for (const rolls of [1, 2]) {
    const start = design.seedStarts[rolls];
    let count = 0;
    for (let seed = start; seed < start + design.seedWindow && count < design.perRoll; seed++) {
      const stream = fairRollStream(seed);
      const opening = { turnsRemaining: 28, rollsRemaining: 2, currentDice: stream[0][0],
        scorecard: Object.fromEntries(CATEGORIES.map(c => [c, Array(4).fill(null)])) };
      suffixScore(opening, fastV1Guide(opening), stream, fastV1Guide, (position, action) => {
        if (position.turnsRemaining !== design.turnsRemaining || position.rollsRemaining !== rolls) return;
        const v1 = actionId(action);
        assert.equal(actionId(recommend(position).actions[0]), v1);
        roots.push({ seed, position, v1 });
        count++;
      });
    }
    assert.equal(count, design.perRoll);
  }
  return roots;
}

function pack({ actions, denominator, ...meta }, v1) {
  if (!actions) return meta;
  assert.equal(typeof actions[v1], 'bigint');
  const best = Object.values(actions).reduce((a, b) => a > b ? a : b);
  return { ...meta, denominator: String(denominator),
    actions: Object.fromEntries(Object.entries(actions).map(([id, q]) => [id, String(q)])),
    best: Object.keys(actions).filter(id => actions[id] === best).sort(),
    regretBP: Number(best - actions[v1]) / Number(denominator) };
}

function check(rows, roots) {
  assert.equal(rows.length, roots.length);
  for (const [index, row] of rows.entries()) {
    const { reference, lattice, first, ...root } = row;
    assert.deepEqual(root, roots[index]);
    assert.equal(first, index % 2 ? 'lattice' : 'reference');
    for (const result of [reference, lattice]) {
      if (result.status !== 'SOLVED_INTEGER') {
        assert(['TIMEOUT', 'STATE_LIMIT'].includes(result.status));
        assert(!result.actions && !result.denominator);
        continue;
      }
      assert.equal(BigInt(result.denominator), 7776n ** BigInt(30 + root.position.rollsRemaining));
      assert(result.states <= BUDGET.cap && result.states > 0);
      assert(result.regretBP >= 0);
      const { best, regretBP } = pack({
        actions: Object.fromEntries(Object.entries(result.actions).map(([id, q]) => [id, BigInt(q)])),
        denominator: BigInt(result.denominator),
      }, root.v1);
      assert.deepEqual(result.best, best);
      assert.equal(result.regretBP, regretBP);
    }
    if (reference.actions && lattice.actions) {
      assert.equal(reference.states, lattice.states);
      assert.equal(reference.denominator, lattice.denominator);
      assert.deepEqual(reference.actions, lattice.actions);
    }
  }
}

const [mode, ...args] = process.argv.slice(2);
const roots = collect();
if (mode === '--merge') {
  const rows = args.flatMap(path => JSON.parse(readFileSync(path)));
  check(rows, roots);
  console.log(JSON.stringify({ design, rows }, null, 2));
} else if (mode === '--frozen') {
  const frozen = JSON.parse(readFileSync(new URL('./eleven-turn-reroll-frontier-results.json', import.meta.url)));
  assert.deepEqual(frozen.design, design);
  check(frozen.rows, roots);
  console.log('PASS: sample, exact denominator and V1 regret, cap accounting and matched numerator parity');
} else {
  const [optimized, offsetText, countText] = args;
  const offset = Number(offsetText);
  const rows = roots.slice(offset, offset + Number(countText)).map((root, i) => {
    const run = bin => pack(nativeProbe(bin, root.position, BUDGET.cap, BUDGET.timeoutMs,
      { maxTurns: design.turnsRemaining }), root.v1);
    const first = (offset + i) % 2 ? 'lattice' : 'reference';
    const a = run(first === 'lattice' ? optimized : mode);
    const b = run(first === 'lattice' ? mode : optimized);
    const [reference, lattice] = first === 'lattice' ? [b, a] : [a, b];
    if (process.env.ORACLE_PROGRESS) console.error(root.seed, reference.status, lattice.status, lattice.regretBP);
    return { ...root, first, reference, lattice };
  });
  console.log(JSON.stringify(rows));
}
