import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { recommend } from '../../src/logic/oracle/index.js';
import { makeDeepSolver } from './deep-paired-benchmark.mjs';
import { actionId } from './rollout-screen.mjs';
import { makeWholeTurnPolicy, pairedWholeTurns } from './whole-turn-paired.mjs';

const [native] = process.argv.slice(2);
assert(native);
const previous = JSON.parse(readFileSync(new URL('./compact-tail-results.json', import.meta.url)));
const position = previous.rows.find(({ remaining }) => remaining === 9).position;
const guide = (p) => recommend(p).actions[0];
function fakeSuccess(p) {
  // Synthetic routing fixture only: use one policy choice as a sole
  // winner, not a purported numerical solution of this game.
  return { status: 'SOLVED_INTEGER', denominator: 1n, states: 1, solverMs: 1,
    actions: { [actionId(guide(p))]: 0n },
    later: (sub) => [guide(sub)] };
}
const policy = makeWholeTurnPolicy(() => ({ status: 'STATE_LIMIT' }), fakeSuccess, true);
assert.equal(policy(position).status, 'EXACT');
assert.equal(policy({ ...position, rollsRemaining: 1 }).status, 'OPTIMAL_SET');
assert.equal(policy({ ...position, turnsRemaining: 8, rollsRemaining: 1 }).status, 'SKIPPED');
assert.equal(policy({ ...position, turnsRemaining: 7 }).status, 'STATE_LIMIT');
assert.equal(policy({ ...position, rollsRemaining: 1 }).status, 'SKIPPED');

const common = makeDeepSolver(native, 100000, 12000);
const bySeed = pairedWholeTurns(common, (p) => p.turnsRemaining === 9 ? fakeSuccess(p) :
  { status: p.turnsRemaining === 10 ? 'STATE_LIMIT' : 'TIMEOUT' }, 1, 597000);
const [pair] = bySeed.pairs;
assert.deepEqual(pair.scores.firstRoll, pair.scores.wholeTurn);
assert.equal(pair.overridesAfterFirst, 0);
assert(pair.plansUsed > 0);
assert.equal(bySeed.deepRoutes.wholeTurn['10:2'].stateLimit, 1);
assert.equal(bySeed.deepRoutes.wholeTurn['8:2'].timeout, 1);
assert.equal(bySeed.deepRoutes.firstRoll['9:1'].skipped, 1);
assert.equal(bySeed.deepRoutes.wholeTurn['9:1'].plan, 1);
for (const arm of ['firstRoll','wholeTurn']) for (const phase of ['early','middle']) {
  assert.equal(bySeed.phaseMetrics[arm][phase].decisions, bySeed.phaseMetrics.v1[phase].decisions);
}
console.log('PASS: whole-turn routing, cache lifetime, tie preservation, cap/timeout fallback and phase isolation');
