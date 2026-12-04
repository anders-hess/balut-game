import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DESIGN,acceptedId,selectChallenger,sharedScreen } from './earlier-hold-shortlist.mjs';
import { estimateEarlierContinuation,signedSuccessors,successorDistribution } from './earlier-last-hold.mjs';
const a='hold:000002', b='hold:000022', c='hold:000012';
const s=(id,mean,approx95)=>({id,mean,approx95});
assert.equal(selectChallenger([b,c],{scores:[s(c,0.12,[0.02,0.21]),s(b,0.12,[0.02,0.21])]}).id,b);
assert.equal(selectChallenger([b],{scores:[s(b,0.20,[-0.09,0.40])]}),null);
assert.equal(selectChallenger([b],{scores:[s(b,0.09,[0.03,0.15])]}),null);
assert.equal(selectChallenger([b],{scores:[s(b,0.20,null)]}),null);
assert.equal(acceptedId(a,b,{verdict:'POSITIVE'}),b);
assert.equal(acceptedId(a,b,{verdict:'NEGATIVE'}),a);
assert.equal(acceptedId(a,b,{verdict:'UNRESOLVED'}),a);
assert.equal(acceptedId(a,null,null),a);

const load=f=>JSON.parse(readFileSync(new URL(f,import.meta.url)));
const prior=load('./earlier-last-hold-results.json');
const fixture=prior.rows.find(r=>r.switched&&r.phase==='middle');
const signed=signedSuccessors(successorDistribution(fixture.position,fixture.v1),successorDistribution(fixture.position,fixture.nominee));
const screen=sharedScreen(fixture.position,[{id:fixture.nominee,signed},{id:fixture.v1,signed:[]}],2,24000000);
const independent=estimateEarlierContinuation(fixture.position,signed,24000000,2);
assert.equal(screen.states,signed.length);
assert.equal(screen.scores[0].mean,independent.mean);
assert.deepEqual(screen.scores[0].approx95,independent.approx95);
assert.equal(screen.scores[1].mean,0);

if(process.argv.includes('--frozen')){
  const {design,rows}=load('./earlier-hold-shortlist-results.json');
  assert.deepEqual(design,DESIGN);
  assert.equal(rows.length,2*DESIGN.count);
  const old=new Set(prior.rows.map(r=>r.seed));
  assert.equal(new Set(rows.map(r=>r.seed)).size,rows.length);
  for(const [i,r] of rows.entries()){
    const phase=i<DESIGN.count?'early':'middle';
    assert.equal(r.phase,phase);
    assert(!old.has(r.seed)&&r.seed>=DESIGN[phase+'Seed']&&r.seed<DESIGN[phase+'Seed']+500);
    assert.equal(r.position.turnsRemaining,DESIGN[phase+'Turns']);
    assert.equal(r.position.rollsRemaining,1);
    assert(r.slate.length>=1&&r.slate.length<=3&&!r.slate.includes(r.v1));
    assert.deepEqual(r.screen.scores.map(s=>s.id),r.slate);
    assert.equal(r.screen.n,DESIGN.screening);
    assert.equal(r.screen.seedBase,DESIGN.rootBase+i*DESIGN.pathStride);
    assert.equal(r.nominated,selectChallenger(r.slate,r.screen)?.id??null);
    if(r.nominated){
      assert.equal(r.confirm.n,DESIGN.confirm);
      assert.equal(r.confirm.seedBase,r.screen.seedBase+512);
    }else assert(!r.confirm);
    assert.equal(r.chosen,acceptedId(r.v1,r.nominated,r.confirm));
  }
}
console.log('PASS: shared paired values, candidate selection, independent confirmation and frozen phase sample');
