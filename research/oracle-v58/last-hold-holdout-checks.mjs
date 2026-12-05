import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DESIGN,chooseLastHold } from './last-hold-holdout.mjs';
const a={id:'hold:000001',type:'REROLL',held:[6],lower:1n};
const b={id:'hold:000011',type:'REROLL',held:[5,6],lower:2n};
const s={id:'score:choice:13',type:'SCORE_NOW',category:'choice',score:13,lower:100n};
const window={turnsRemaining:8,rollsRemaining:1};
assert.deepEqual(chooseLastHold(window,a,[s,b,a]),{
  baseline:a.id,nominee:b.id,bestFeasibleScore:s.id,wouldSwitch:true
});
assert.equal(chooseLastHold(window,b,[s,b,a]).wouldSwitch,false);
assert.equal(chooseLastHold(window,b,[s,{...a,lower:2n},b]).wouldSwitch,false);
assert.equal(chooseLastHold(window,s,[s,b,a]),null);
assert.equal(chooseLastHold({...window,rollsRemaining:2},a,[s,b,a]),null);
assert.equal(chooseLastHold({...window,turnsRemaining:9},a,[s,b,a]),null);

if(process.argv.includes('--frozen')){
  const load=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)));
  const prior=new Set(load('./last-reroll-audit-results.json').rows.map(r=>r.seed));
  const {design,rows}=load('./last-hold-holdout-results.json');
  assert.deepEqual(design,DESIGN);
  assert.equal(rows.length,DESIGN.count);
  assert.equal(new Set(rows.map(r=>r.seed)).size,rows.length);
  assert.deepEqual(rows.map(r=>r.seed),rows.map(r=>r.seed).sort((a,b)=>a-b));
  for(const r of rows){
    assert(!prior.has(r.seed)&&r.seed>=DESIGN.seedStart&&r.seed<DESIGN.seedStop);
    assert.equal(r.position.rollsRemaining,1);
    assert.equal(r.position.turnsRemaining,8);
    assert.equal(r.gate.baseline,r.v1);
    assert(r.gate.baseline.startsWith('hold:')&&r.gate.nominee.startsWith('hold:'));
    if(r.gate.wouldSwitch)assert.notEqual(r.gate.baseline,r.gate.nominee);
    if(!r.exact){
      assert(['STATE_LIMIT','TIMEOUT'].includes(r.status));
      continue;
    }
    const e=r.exact;
    assert.equal(r.status,'SOLVED_INTEGER');
    assert.equal(e.gateGainBP,r.gate.wouldSwitch?e.candidateBP:0);
    assert.equal(Math.sign(e.gateGainBP),e.gateGainSign);
    assert(e.gateRegretBP>=0&&e.baselineRegretBP>=e.withinFamilyRegretBP);
    assert(Math.abs(e.gateRegretBP+e.gateGainBP-e.baselineRegretBP)<1e-12);
  }
}
console.log('PASS: last-reroll hold-only gate, strict tie preference, disjoint sample, and exact regret');
