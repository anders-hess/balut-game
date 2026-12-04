import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { extraDecision,EXTRA_PAIRS,targetedConfirm } from './targeted-confirm.mjs';

const prior=(mean)=>({confirmed:{mean},chosen:'v1',leader:'alt'});
const enough=Array.from({length:EXTRA_PAIRS},(_,i)=>i%2?1:0);
const worse=enough.map(x=>-x);
assert.deepEqual(extraDecision({...prior(0.9),chosen:'alt'},'v1',()=>assert.fail()),{status:'KEEP_INITIAL',chosen:'alt'});
assert.equal(extraDecision({...prior(0.9),confirmed:null},'v1',()=>assert.fail()).status,'NO_EXTRA');
assert.equal(extraDecision(prior(0.05),'v1',()=>assert.fail()).status,'NO_EXTRA');
assert.equal(extraDecision(prior(0.1),'v1',()=>enough).status,'ACCEPT_EXTRA');
assert.equal(extraDecision(prior(0.3),'v1',()=>worse).status,'REJECT_EXTRA');
assert.equal(extraDecision(prior(0.3),'v1',()=>enough.map(()=>1)).status,'REJECT_EXTRA');
assert.throws(()=>extraDecision(prior(0.3),'v1',()=>[1,2]));
const seen=new Set();
const positive=targetedConfirm({baseline:'v1',nominee:'alt',screenSeed:1000},(id,seed)=>{
  assert(!seen.has(id+':'+seed));seen.add(id+':'+seed);
  if(id==='v1') return 10;
  if(seed<1256) return 11+seed%2;
  if(seed<1512) return seed%2===0?8:13;
  return 10+seed%2;
});
assert.equal(positive.previous.chosen,'v1');
assert.equal(positive.next.chosen,'alt');
assert.equal(positive.next.status,'ACCEPT_EXTRA');
assert.equal(positive.trajectories,128+2*EXTRA_PAIRS);
assert.equal(seen.size,positive.trajectories);

if(process.argv.includes('--frozen')){
  const r=JSON.parse(readFileSync(new URL('./targeted-confirm-results.json',import.meta.url)));
  assert.equal(r.boundary.length,15);
  assert.equal(r.middle.length,24);
  assert.equal(r.archivedBoundary.length,15);
  assert.equal(r.archivedMiddle.length,14);
  for(const x of [...r.archivedBoundary,...r.archivedMiddle]){
    if(x.next.independent){
      assert.equal(x.previous,x.baseline);
      assert(x.priorMean>=0.1);
      assert.equal(x.next.independent.pairs,EXTRA_PAIRS);
      assert(x.extraSeed>=15500000);
    }
    if(x.next.status==='ACCEPT_EXTRA') assert(x.next.independent.interval[0]>0.1);
    if(x.next.status==='KEEP_INITIAL') assert.equal(x.next.chosen,x.previous);
    if(x.next.status.endsWith('EXTRA')&&x.next.status!=='ACCEPT_EXTRA') assert.equal(x.next.chosen,x.baseline);
  }
  for(const [name,rows] of Object.entries({boundary:r.boundary,middle:r.middle})){
    const tested=rows.filter(x=>x.comparison);
    assert.equal(r.summary[name].tested,tested.length);
    assert.equal(r.summary[name].expanded,tested.filter(x=>x.comparison.next.independent).length);
    assert.equal(r.summary[name].trajectories,tested.reduce((n,x)=>n+x.comparison.trajectories,0));
    for(const {comparison:x} of tested){
      if(x.next.independent){
        assert.equal(x.previous.chosen,x.baseline);
        assert(x.previous.confirmed.mean>=0.1);
        assert.equal(x.next.independent.pairs,EXTRA_PAIRS);
        assert.equal(x.trajectories,x.previous.trajectories+2*EXTRA_PAIRS);
        assert(x.extraSeed>x.confirmSeed+32);
      }
    }
  }
}
console.log('PASS: independent extension, unchanged withdrawals and budget accounting');
