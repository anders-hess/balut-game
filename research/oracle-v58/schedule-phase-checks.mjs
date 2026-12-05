import assert from 'node:assert/strict';
import { evaluate } from './action-bellman.mjs';
import { fairRollStream, play } from './paired-benchmark.mjs';
import { inPhase } from './schedule-phase-paired.mjs';

const stream = fairRollStream(587000);
const v1 = play(stream, 'v1');
const ids = (game) => game.trace.map((turn) => turn.map(({ id }) => id));
for (const [mode, phase] of [['early-experiment', 'early'], ['mid-experiment', 'middle']]) {
  const turns = new Set();
  const arm = play(stream, mode, v1.trace, 2, undefined, (position) => {
    assert(inPhase(position.turnsRemaining, phase));
    turns.add(position.turnsRemaining);
    const legal = evaluate({ ...position, lookahead: 1 });
    // With no strict advantage the candidate must not replace any V1 action.
    return { status: 'FEASIBLE_LOWER', actions: legal.actions.map((a) => ({ ...a, lower: 0n })) };
  });
  assert.equal(turns.size, 9);
  assert.deepEqual(ids(arm), ids(v1));
  assert.equal(arm.totalBig, v1.totalBig);
  assert(Object.values(arm.scheduleComparisons).every(({ overrides }) => overrides === 0));
  assert.equal(Object.values(arm.scheduleComparisons).reduce((s, row) => s + row.decisions, 0), arm.phases[phase].decisions);
}
assert(!inPhase(19, 'early'));
assert(!inPhase(20, 'middle'));
assert(!inPhase(10, 'middle'));
console.log('PASS: early/middle boundaries, off-phase V1, and retaining V1 for tied bounds');
