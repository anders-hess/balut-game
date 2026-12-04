import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { DESIGN,classifyOptions } from './threshold-score-audit.mjs';
import { acceptedId,selectChallenger } from './earlier-hold-shortlist.mjs';
const scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,[null,null,null,null]]));
scorecard.fours=[16,16,16,null];
const p={scorecard,currentDice:[1,1,1,4,6],rollsRemaining:0};
const m=new Map(classifyOptions(p).map(r=>[r.id,r]));
assert.equal(m.get('score:fours:4').family,'bank');
assert.equal(m.get('score:fours:4').categoryBP,2);
assert.equal(m.get('score:choice:13').family,'defer');
assert.equal(m.get('score:sixes:6').categoryBP,0);
const b=classifyOptions({...p,currentDice:[6,6,6,6,6]});
assert.equal(b.find(r=>r.id==='score:balut:50').family,'perBalut');
assert.equal(b.find(r=>r.id==='score:balut:50').categoryBP,2);

if(process.argv.includes('--frozen')){
  const {design,rows}=JSON.parse(readFileSync(new URL('./threshold-score-audit-results.json',import.meta.url)));
  assert.deepEqual(design,DESIGN);
  assert.equal(rows.length,2*DESIGN.count);
  assert.equal(new Set(rows.map(r=>r.seed+':'+r.position.turnsRemaining)).size,rows.length);
  for(const [i,r] of rows.entries()){
    assert.equal(r.family,i<DESIGN.count?'bank':'defer');
    assert(r.seed>=DESIGN.seedStart&&r.seed<DESIGN.seedStop);
    assert(r.position.turnsRemaining>=DESIGN.turnMin&&r.position.turnsRemaining<=DESIGN.turnMax);
    const options=classifyOptions(r.position).map(({action,...rest})=>rest);
    assert.deepEqual(r.options,options);
    const baseline=options.find(o=>o.id===r.v1);
    assert.equal(baseline.family,r.family);
    const candidates=options.filter(o=>o.family===(r.family==='bank'?'defer':'bank')).map(o=>o.id);
    assert.deepEqual(r.screen.scores.map(s=>s.id),candidates);
    assert.equal(r.screen.n,DESIGN.screening);
    assert.equal(r.screen.seedBase,DESIGN.rootBase+i*DESIGN.stride);
    assert.equal(r.nominated,selectChallenger(candidates,r.screen)?.id??null);
    if(r.nominated){
      assert.equal(r.confirm.n,DESIGN.confirm);
      assert.equal(r.confirm.seedBase,r.screen.seedBase+512);
      const n=options.find(o=>o.id===r.nominated);
      assert.equal(r.prefixDelta,n.categoryBP+n.bonusBP-baseline.categoryBP-baseline.bonusBP);
      assert.equal(r.futureDelta,r.confirm.mean-r.prefixDelta);
    }else assert(!r.confirm&&r.prefixDelta===null&&r.futureDelta===null);
    assert.equal(r.chosen,acceptedId(r.v1,r.nominated,r.confirm));
  }
}
console.log('PASS: threshold credit, per-Balut exclusion, bank/defer coverage and isolated score deltas');
