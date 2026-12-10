import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { screenSlates } from './shortlist-rollout.mjs';

const request = {baseline:'v1',nominees:['a','b','c'],screenSeed:1000,confirmSeed:2000};
const seen=new Set();
const positive=screenSlates(request,(id,seed)=>{
  assert(!seen.has(id+'/'+seed),'cache must make identical trajectories unique');
  seen.add(id+'/'+seed);
  if(id==='a') return 9;
  if(id==='b') return 11+seed%2;
  if(id==='c') return 10;
  return 10;
});
assert.equal(positive.one.chosen,'v1');
assert.equal(positive.one.confirmed,null);
assert.equal(positive.one.trajectories,64);
assert.equal(positive.three.chosen,'b');
assert.equal(positive.three.trajectories,128);
assert.equal(positive.three.screeningPairs,16);
assert.equal(positive.one.screeningPairs,32);
assert.equal(positive.uniqueTrajectories,seen.size);

const reversed = screenSlates(request,(id,seed)=>id==='a'?
  seed<2000?11+seed%2:9-seed%2
  :10);
for(const arm of ['one','three']){
  assert.equal(reversed[arm].leader,'a');
  assert(reversed[arm].confirmed.mean<0);
  assert.equal(reversed[arm].chosen,'v1');
  assert.equal(reversed[arm].trajectories,128);
}
assert.throws(()=>screenSlates({...request,confirmSeed:1030},()=>10));
assert.throws(()=>screenSlates({...request,nominees:['a','a']},()=>10));
assert.throws(()=>screenSlates({...request,nominees:['a','v1']},()=>10));

if(process.argv.includes('--frozen')){
  const r=JSON.parse(readFileSync(new URL('./shortlist-rollout-results.json',import.meta.url)));
  assert.equal(r.boundary.length,15);
  assert.equal(r.midgame.length,12);
  assert(r.replications.every((x)=>x.n===512 && x.wins+x.ties+x.losses===512 && x.seedBase>=13207000));
  for(const rows of [r.boundary,r.midgame]) for(const {screen} of rows){
    assert.equal(screen.budgetPerArm,128);
    assert(screen.confirmSeed>screen.screenSeed+64);
    for(const arm of ['one','three']){
      const x=screen[arm];
      assert(x.trajectories<=128);
      assert.equal(x.trajectories,(x.screening.length+1)*x.screeningPairs+(x.confirmed?64:0));
      if(x.chosen!==screen.baseline){
        assert.equal(x.chosen,x.leader);
        assert(x.confirmed.mean>=0.1&&x.confirmed.approx95[0]>0);
      }
    }
  }
  for(const [key,rows] of Object.entries({boundary:r.boundary,midgame:r.midgame})){
    for(const arm of ['one','three']){
      assert.equal(r.summary[key][arm].confirmations,rows.filter(x=>x.screen[arm].confirmed).length);
      assert.equal(r.summary[key][arm].overrides,rows.filter(x=>x.screen[arm].chosen!==x.screen.baseline).length);
    }
  }
}
console.log('PASS: shared trajectories, independent confirmation, budget and fallback checks');
