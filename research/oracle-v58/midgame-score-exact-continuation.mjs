import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { evaluate } from './action-bellman.mjs';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { fairRollStream, summarize } from './paired-benchmark.mjs';
import { suffixScore } from './rollout-screen.mjs';
import { collect, screen } from './whole-board-score-gate.mjs';

const load = path => JSON.parse(readFileSync(path));
const prior = load(new URL('./midgame-score-gate-holdout-results.json', import.meta.url));
const selected = prior.fresh.filter(r => r.label);
const design = { seed: prior.design.seed, first: 48000000, stride: 2048, n: 16,
  tailTurns: 7, cap: 100000, timeoutMs: 12000 };
const D = 7776n ** BigInt(3 * design.tailTurns);
const probeDice = [1, 2, 3, 4, 5];

function sanity(binary) {
  // Independent JS Bellman continuation at a one-slot, nonconstant Choice scorecard.
  const choice = [22, 23, 30, null];
  const scorecard = Object.fromEntries(CATEGORIES.map(c => [c, c === 'choice' ? choice : [0, 0, 0, 0]]));
  const root = { turnsRemaining: 1, rollsRemaining: 2, scorecard, currentDice: probeDice };
  const expected = new Map(), factorial = [1, 1, 2, 6, 24, 120];
  let total = 0n, mass = 0;
  for (let a = 1; a <= 6; a++) for (let b = a; b <= 6; b++)
    for (let c = b; c <= 6; c++) for (let d = c; d <= 6; d++)
      for (let e = d; e <= 6; e++) {
        const dice = [a, b, c, d, e];
        const multiplicity = 120 / [1, 2, 3, 4, 5, 6]
          .reduce((m, j) => m * factorial[dice.filter(x => x === j).length], 1);
        const x = evaluate({ ...root, currentDice: dice, lookahead: 1 });
        const best = x.actions.reduce((m, q) => q.lower > m ? q.lower : m, x.actions[0].lower);
        expected.set(dice.join(''), best);
        total += BigInt(multiplicity) * best;
        mass += multiplicity;
      }
  assert.equal(mass, 7776); assert.equal(expected.size, 252);
  assert(new Set(expected.values()).size > 1);
  const x = nativeProbe(binary, root, design.cap, design.timeoutMs, { beforeRoll: true });
  assert.equal(x.status, 'SOLVED_INTEGER');
  assert.equal(x.turnStart.denominator, 7776n ** 3n);
  assert.equal(x.turnStart.numerator, total);
  const other = nativeProbe(binary, { ...root, currentDice: [6, 6, 6, 6, 6] },
    design.cap, design.timeoutMs, { beforeRoll: true });
  assert.deepEqual(other.turnStart, x.turnStart);
  assert.notDeepEqual(other.actions, x.actions);
  return { histograms: mass === 7776 ? expected.size : 0, numerator: String(total),
    denominator: String(x.turnStart.denominator) };
}

export function study(binary, indices, opts) {
  const roots = collect('middle', 0, prior.design.games, prior.design.seed);
  return studySelected(binary, selected, roots, indices, opts);
}

export function studySelected(binary, candidates, roots, indices,
  { first = design.first, offset = 0, n = design.n } = {}) {
  const memo = new Map();
  function arm(root, action, stream) {
    let tail;
    const v1 = suffixScore(root.position, action, stream, fastV1Guide, p => {
      if (p.turnsRemaining === design.tailTurns && p.rollsRemaining === 2) tail = p.scorecard;
    });
    assert(tail);
    const key = JSON.stringify(tail);
    if (!memo.has(key)) memo.set(key, nativeProbe(binary, { turnsRemaining: design.tailTurns,
      rollsRemaining: 2, scorecard: tail, currentDice: probeDice }, design.cap, design.timeoutMs, { beforeRoll: true }));
    const x = memo.get(key);
    if (x.turnStart) assert.equal(x.turnStart.denominator, D);
    return { v1, status: x.status, numerator: x.turnStart?.numerator };
  }
  return indices.map(i => {
    const picked = candidates[i], root = roots.find(r => r.seed === picked.seed);
    assert.deepEqual(screen(root), picked.gate);
    const b = root.options.find(o => o.id === picked.gate.id);
    const start = first + i * design.stride + offset;
    const pairs = Array.from({ length: n }, (_, j) => {
      const stream = fairRollStream(start + j);
      const x = arm(root, root.a.action, stream), y = arm(root, b.action, stream);
      return { v1: y.v1 - x.v1, statuses: [x.status, y.status],
        gain: x.numerator === undefined || y.numerator === undefined ? null : String(y.numerator - x.numerator) };
    });
    if (process.env.ORACLE_PROGRESS) console.error(root.seed, pairs.filter(p => p.gain !== null).length);
    return { seed: root.seed, start, pairs };
  });
}
function verify(rows) {
  assert.deepEqual(rows.map(r => r.seed), selected.map(r => r.seed));
  const labels = rows.map((r, i) => {
    assert.equal(r.start, design.first + i * design.stride); assert.equal(r.pairs.length, design.n);
    for (const p of r.pairs) {
      assert(Number.isInteger(p.v1));
      assert.equal(p.statuses.length, 2);
      assert(p.statuses.every(x => ['SOLVED_INTEGER', 'STATE_LIMIT', 'TIMEOUT'].includes(x)));
      assert.equal(p.gain !== null, p.statuses.every(x => x === 'SOLVED_INTEGER'));
    }
    const solved = r.pairs.filter(p => p.gain !== null);
    return { seed: r.seed, solved: solved.length, v1: summarize(r.pairs.map(p => p.v1)),
      exactTail: solved.length === r.pairs.length ?
        summarize(solved.map(p => Number(BigInt(p.gain)) / Number(D))) : null };
  });
  const complete = labels.filter(r => r.exactTail);
  return { roots: labels.length, complete: complete.length, solved: labels.reduce((s, r) => s + r.solved, 0),
    pairs: rows.length * design.n, denominator: String(D), labels,
    combined: complete.length === labels.length ? summarize(complete.map(r => r.exactTail.mean)) : null };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [mode, ...rest] = process.argv.slice(2);
  if (mode === '--sanity') console.log(JSON.stringify(sanity(rest[0])));
  else if (mode === '--merge') {
    const rows = rest.slice(1).flatMap(load);
    console.log(JSON.stringify({ design, sanity: load(rest[0]), rows, summary: verify(rows) }, null, 2));
  } else if (mode === '--frozen') {
    const data = load(new URL('./midgame-score-exact-continuation-results.json', import.meta.url));
    assert.deepEqual(data.design, design); assert.deepEqual(data.summary, verify(data.rows));
    const check = sanity(rest[0]);
    assert.deepEqual(data.sanity, check);
    console.log('PASS: independent histogram integration, live-reroll invariance, and exact-tail pairing');
  } else console.log(JSON.stringify(study(mode, rest.map(Number))));
}
