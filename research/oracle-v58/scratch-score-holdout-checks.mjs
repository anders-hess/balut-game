import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chooseScratchSwitch, DESIGN } from './scratch-score-holdout.mjs';
const a = { id: 'score:fives:0', type: 'SCORE_NOW', score: 0, lower: 99n };
const b = { id: 'score:straight:0', type: 'SCORE_NOW', score: 0, lower: 101n };
const c = { id: 'score:choice:13', type: 'SCORE_NOW', score: 13, lower: 100n };
const d = { id: 'score:sixes:18', type: 'SCORE_NOW', score: 18, lower: 102n };
const pos = { turnsRemaining: 9, rollsRemaining: 0 };
assert.deepEqual(chooseScratchSwitch(pos, a, [d,a,c,b]), {
  nominations: { scratch:b.id, positive:d.id }, wouldSwitch:true
});
assert.equal(chooseScratchSwitch(pos, a, [c,b,a]).wouldSwitch, false);
assert.equal(chooseScratchSwitch(pos, a, [{ ...c, lower: b.lower },b,a]).wouldSwitch, false);
assert.equal(chooseScratchSwitch(pos, c, [a,b,c]), null);
assert.equal(chooseScratchSwitch({...pos, rollsRemaining:1}, a, [a,b,c]), null);
assert.equal(chooseScratchSwitch({...pos, turnsRemaining:7}, a, [a,b,c]), null);
assert.equal(chooseScratchSwitch({...pos, turnsRemaining:11}, a, [a,b,c]), null);
assert.equal(chooseScratchSwitch(pos, a, [a,b]), null);

if (process.argv.includes('--frozen')) {
  const load = name => JSON.parse(readFileSync(new URL(name,import.meta.url)));
  const prior = new Set(load('./scratch-score-contrast-results.json').rows.map(r=>r.seed));
  const { design, rows } = load('./scratch-score-holdout-results.json');
  assert.deepEqual(design, DESIGN);
  assert.equal(rows.length,24);
  for(const turns of DESIGN.turns) assert.equal(rows.filter(r=>r.position.turnsRemaining===turns).length,8);
  assert.equal(new Set(rows.map(r=>r.seed+':'+r.position.turnsRemaining)).size,rows.length);
  for (const r of rows) {
    assert(!prior.has(r.seed) && r.seed >= DESIGN.seedStart && r.seed < DESIGN.seedStop);
    assert(r.baseline.endsWith(':0') && r.position.rollsRemaining===0);
    assert(r.gate.nominations.scratch.endsWith(':0') && !r.gate.nominations.positive.endsWith(':0'));
    if (!r.exact) {
      assert(['STATE_LIMIT','TIMEOUT'].includes(r.status));
      continue;
    }
    const e = r.exact;
    assert.equal(r.status, 'SOLVED_INTEGER');
    assert.equal(e.gateGainBP, r.gate.wouldSwitch ? e.challengerDeltaBP : 0);
    assert.equal(Math.sign(e.gateGainBP), e.gateGainSign);
    assert(e.gateRegretBP >= 0);
    assert(Math.abs(e.gateRegretBP+e.gateGainBP-e.v1RegretBP)<1e-12);
  }
}
console.log('PASS: locked one-way switch, tie handling, eligibility, and holdout accounting');
