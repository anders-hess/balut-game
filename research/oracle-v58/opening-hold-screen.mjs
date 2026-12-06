import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { uniqueSubsets } from '../../src/logic/oracle/probabilities.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { compareTotals } from './midgame-confirm-runtime.mjs';
import { accept } from './midgame-score-confirm.mjs';
import { actionId } from './rollout-screen.mjs';

const design = { turns: 28, rolls: 2, histograms: 252, diceOrders: 7776,
  block: 32, paths: 130000000, stride: 2048, selectN: 96, evalN: 256,
  evalOffset: 1024, minimum: 0.05, adaptiveTurns: 2 };
const card = Object.fromEntries(CATEGORIES.map(c => [c, Array(4).fill(null)]));
const histogram = dice => dice.slice().sort((a, b) => a - b).join('');
const positionFor = currentDice => ({
  currentDice, scorecard: card, turnsRemaining: design.turns, rollsRemaining: design.rolls,
});
function population() {
  const members = new Map(), guide = cachedV1Guide().guide;
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++)
    for (let c = 1; c <= 6; c++) for (let d = 1; d <= 6; d++)
      for (let e = 1; e <= 6; e++) {
        const dice = [a, b, c, d, e], key = histogram(dice);
        if (!members.has(key)) {
          const position = positionFor(key.split('').map(Number));
          const id = actionId(guide(position));
          members.set(key, { key, position, id, mass: 0, orderDifferences: 0 });
        }
        const item = members.get(key);
        item.mass++;
        if (actionId(guide(positionFor(dice))) !== item.id) item.orderDifferences++;
      }
  return [...members.values()].sort((a, b) => a.key.localeCompare(b.key));
}
function block(offset) {
  const roots = population();
  assert.equal(roots.length, design.histograms);
  return roots.slice(offset, offset + design.block).map((root, j) => {
    const { position, key, mass, id, orderDifferences } = root, index = offset + j;
    const baseline = recommend(position).actions[0];
    assert.equal(actionId(baseline), id);
    const { actions, denominator } = evaluateFeasibleSchedule({ ...position, adaptiveTurns: design.adaptiveTurns });
    const legal = uniqueSubsets(position.currentDice).filter(held => held.length < 5)
      .map(held => actionId({ type: 'REROLL', held })).sort();
    assert.deepEqual(actions.filter(x => x.type === 'REROLL').map(x => x.id).sort(), legal);
    const a = actions.find(x => x.id === id), b = actions.find(x => x.type === 'REROLL' && x.id !== id);
    assert(a && b);
    const delta = b.lower - a.lower;
    // At 28 turns the denominator exceeds the safe Float64 range.
    const margin = Number(delta * 1000000000000n / denominator) / 1e12;
    assert(Number.isFinite(margin));
    const marginOrder = delta * 20n < denominator ? -1 : delta * 20n > denominator ? 1 : 0;
    const gate = marginOrder >= 0, seed = design.paths + index * design.stride;
    const row = { index, key, mass, id, orderDifferences, b: b.id, margin, marginOrder, gate };
    if (!gate) return row;
    const forced = { position, a: { action: baseline }, b: { action: b } };
    const pair = (first, n) => compareTotals(forced, first, n, cachedV1Guide().guide);
    const selection = pair(seed, design.selectN);
    const chosen = accept(selection);
    return { ...row, seed, selection, chosen,
      fresh: chosen ? pair(seed + design.evalOffset, design.evalN) : null };
  });
}
function check(rows) {
  assert.equal(rows.length, design.histograms);
  assert.equal(new Set(rows.map(r => r.key)).size, rows.length);
  assert.equal(rows.reduce((s, r) => s + r.mass, 0), design.diceOrders);
  let orderedDifferences = 0, nominatedMass = 0, acceptedMass = 0, gain = 0;
  let observedPositive = 0, observedNegative = 0, variance = 0;
  for (const [i, row] of rows.entries()) {
    assert.equal(row.index, i);
    assert(i === 0 || rows[i - 1].key < row.key);
    orderedDifferences += row.orderDifferences;
    assert([-1, 0, 1].includes(row.marginOrder));
    assert.equal(row.gate, row.marginOrder >= 0);
    if (Math.abs(row.margin - design.minimum) > 1e-12)
      assert.equal(row.marginOrder, Math.sign(row.margin - design.minimum));
    if (!row.gate) continue;
    nominatedMass += row.mass;
    assert.equal(row.seed, design.paths + i * design.stride);
    assert.equal(row.selection.n, design.selectN);
    assert.equal(row.chosen, accept(row.selection));
    assert.equal(Boolean(row.fresh), row.chosen);
    if (!row.chosen) continue;
    assert.equal(row.fresh.n, design.evalN);
    acceptedMass += row.mass;
    const weight = row.mass / design.diceOrders;
    gain += weight * row.fresh.total.mean;
    if (row.fresh.total.approx95) {
      const [lo, hi] = row.fresh.total.approx95;
      variance += (weight * (hi - lo) / (2 * 1.96)) ** 2;
    }
    observedPositive += Number(row.fresh.total.mean > 0);
    observedNegative += Number(row.fresh.total.mean < 0);
  }
  return { orderedDifferences, nominated: rows.filter(r => r.gate).length, nominatedMass,
    accepted: rows.filter(r => r.chosen).length, acceptedMass,
    observedPositive, observedNegative, weightedV1ContinuationGain: gain,
    approximateDiceSampling95: variance ?
      [gain - 1.96 * Math.sqrt(variance), gain + 1.96 * Math.sqrt(variance)] : null };
}
const [mode, ...rest] = process.argv.slice(2);
if (mode === '--merge') {
  const rows = rest.flatMap(f => JSON.parse(readFileSync(f)));
  console.log(JSON.stringify({ design, rows, summary: check(rows) }, null, 2));
} else if (mode === '--frozen') {
  const r = JSON.parse(readFileSync(new URL('./opening-hold-screen-results.json', import.meta.url)));
  assert.deepEqual(r.design, design); assert.deepEqual(r.summary, check(r.rows));
  console.log('PASS: all sorted opening histograms, ordered dice mass and disjoint rollout accounting');
} else {
  console.log(JSON.stringify(block(Number(mode))));
}
