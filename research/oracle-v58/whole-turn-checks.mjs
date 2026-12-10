import assert from 'node:assert/strict';
import { evaluate } from './action-bellman.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { applyReroll, fairRollStream } from './paired-benchmark.mjs';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { actionId } from './rollout-screen.mjs';
import { bestIds, chooseTied, diceFromKey, prepareExactWholeTurn, readLaterRolls } from './whole-turn-plan.mjs';

const [whole, reference] = process.argv.slice(2);
assert(whole && reference);
const config = { maxTurns: 10 };
const cap = 100000, timeout = 12000;
const call = (binary, p) => nativeProbe(binary, p, cap, timeout, config);
const ready = (p) => prepareExactWholeTurn(whole, p, cap, timeout);
const root = {
  scorecard: { fours: [20, 16, 16, null], fives: [0,0,0,0], sixes: [0,0,0,0],
    straight: [15,15,15,null], fullHouse: [0,0,0,0], choice: [5,5,5,5], balut: [0,0,0,0] },
  currentDice: [1, 1, 3, 5, 6], rollsRemaining: 2, turnsRemaining: 2,
};
const flat = {
  ...root,
  scorecard: { fours: [0,0,0,null], fives: [0,0,0,null], sixes: [0,0,0,null],
    straight: [0,0,0,0], fullHouse: [0,0,0,0], choice: [5,5,5,5], balut: [0,0,0,0] },
  turnsRemaining: 3,
};
const fixture = JSON.parse((await import('node:fs')).readFileSync(
  new URL('./compact-tail-results.json', import.meta.url)));
const recovered = fixture.rows.find((row) => row.newlySolved).position;
const histograms = (left = 5, width = 6, key = '') =>
  width === 1 ? [key + left] : Array.from({ length: left + 1 }, (_, n) =>
    histograms(left-n, width-1, key+n)).flat();
const keys = histograms();
assert.equal(keys.length, 252);
function rootParity(p, plan) {
  const prior = call(reference, p);
  assert.equal(plan.status, 'SOLVED_INTEGER');
  assert.equal(prior.status, 'SOLVED_INTEGER');
  assert.equal(plan.states, prior.states, 'same number of memo states with and without export');
  assert.equal(plan.denominator, prior.denominator);
  assert.deepEqual(plan.actions, prior.actions);
  return Object.keys(plan.actions).length;
}
function exactLater(plan, p, ids) {
  assert.deepEqual(plan.later(p).map(({ id }) => id), ids);
  const v1 = fastV1Guide(p);
  const picked = chooseTied(plan.later(p), v1);
  assert(ids.includes(actionId(picked)));
  if (ids.includes(actionId(v1))) assert.equal(picked, v1, 'preserve V1 on exact ties');
}

const plan = ready(root), flatPlan = ready(flat), recoveredPlan = ready(recovered);
const rootValues = rootParity(root, plan) + rootParity(flat, flatPlan) + rootParity(recovered, recoveredPlan);
assert.throws(() => prepareExactWholeTurn(reference, root, cap, timeout), /plan missing/);
assert.throws(() => ready({ ...root, rollsRemaining: 1 }), /first roll/);
assert.deepEqual(prepareExactWholeTurn(whole, recovered, 1, timeout), { status: 'STATE_LIMIT' });
assert.throws(() => plan.later({ ...flat, rollsRemaining: 0 }), /after scoring/);
assert.throws(() => readLaterRolls([{}, {}], root.scorecard));
let nativePositions = 0, independentPositions = 0, constantPositions = 0;
for (const r of [0, 1]) for (const [i, key] of keys.entries()) {
  const currentDice = diceFromKey(key);
  const p = { ...root, currentDice, rollsRemaining: r };
  const n = call(reference, p);
  const nativeIds = bestIds(n.actions);
  exactLater(plan, p, nativeIds);
  nativePositions++;
  if (i % 23 === 0) {
    const js = evaluate({ ...p, lookahead: 2 });
    assert.equal(js.status, 'EXACT');
    assert.equal(js.denominator, n.denominator);
    assert.deepEqual(n.actions, Object.fromEntries(js.actions.map(({ id, lower }) => [id, lower])));
    independentPositions++;
  }

  const alwaysTie = { ...flat, currentDice, rollsRemaining: r };
  const feasible = evaluate({ ...alwaysTie, lookahead: 1 });
  exactLater(flatPlan, alwaysTie, feasible.actions.map(({ id }) => id).sort((a,b) => a.localeCompare(b)));
  constantPositions++;
}

// Execute the actual plan through a complete turn on fair innovations,
// certifying exactness at the reached outcomes without recomputing for play.
const played = [];
for (const seed of [590010, 590011, 590012, 590013]) {
  const stream = fairRollStream(seed)[26];
  const p = { ...root, currentDice: stream[0] };
  const start = ready(p);
  const startIds = bestIds(start.actions);
  let move = start.first(fastV1Guide(p));
  assert(startIds.includes(actionId(move)));
  let roll = 0;
  let reached = p.currentDice;
  const ids = [actionId(move)];
  while (move.type === 'REROLL') {
    reached = applyReroll(reached, move.held, stream[++roll]);
    const decision = { ...p, currentDice: reached, rollsRemaining: 2 - roll };
    move = chooseTied(start.later(decision), fastV1Guide(decision));
    exactLater(start, decision, bestIds(call(reference, decision).actions));
    ids.push(actionId(move));
  }
  assert.equal(move.type, 'SCORE_NOW');
  played.push({ seed, ids });
}
assert(played.some(({ ids }) => ids.length === 3));
assert(played.some(({ ids }) => ids[0].startsWith('hold:')));
console.log(JSON.stringify({ rootValues, nativePositions, independentPositions, constantPositions,
  compactNineTurnStates: recoveredPlan.states, compactNineTurnTableBytes: recoveredPlan.serializedTableBytes,
  worstFixtureTableBytes: Math.max(plan.serializedTableBytes, flatPlan.serializedTableBytes,
    recoveredPlan.serializedTableBytes),
  played, next: 'paired full games with exact continuation for the whole turn' }, null, 2));
