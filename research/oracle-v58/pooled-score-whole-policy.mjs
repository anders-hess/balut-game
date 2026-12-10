import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {fairRollStream} from './paired-benchmark.mjs';
import {applyScore} from './rollout-screen.mjs';
import {stop,options,panel} from './causal-score-panels.mjs';

const binary=process.argv[2], D=7776n**12n;
const replication=process.env.ORACLE_POOLED_REPLICATION==='1';
const first=replication?3930000000:3920000000, n=replication?1024:512;
const scenarioFirst=replication?4010000000:4000000000;
const [start,end]=process.argv.slice(3).map(Number);
const lo=start??0, hi=end??n;
assert(Number.isInteger(lo)&&Number.isInteger(hi)&&lo>=0&&hi<=n&&lo<hi);
assert(first+n<scenarioFirst&&scenarioFirst+n*64<2**32);

function play(index,improve,stream) {
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const {guide}=cachedV1Guide(256);
  const changes=[];
  let eligible=0;
  for(let t=28;t>=5;t--) {
    const {dice,a}=stop(card,t,stream[28-t],guide);
    let next=applyScore(card,dice,a);
    if(t>=15&&t<=18&&a.smallPoints>0) {
      const positive=options(card,dice).filter(x=>x.score>0);
      if(positive.length>1) {
        eligible++;
        if(improve) {
          const base=positive.findIndex(x=>x.category===a.category);
          assert(base>=0);
          const cards=positive.map(x=>applyScore(card,dice,x));
          const s=scenarioFirst+index*64+(18-t)*16;
          // Frozen pooled strong continuation: v1 through its stopping
          // point at five turns, optimal category there, exact four-turn tail.
          const q=panel(binary,{t,cards},s,16,guide).sums.map(x=>x.strong);
          const pick=q.reduce((best,v,j)=>v>q[best]?j:best,base);
          if(pick!==base && 4n*(q[pick]-q[base])>=16n*D) {
            changes.push({t,from:a.category,to:positive[pick].category});
            next=cards[pick];
          }
        }
      }
    }
    card=next;
  }
  return {card,eligible,changes};
}
const rows=[];
for(let i=lo;i<hi;i++) {
  const seed=first+i, stream=fairRollStream(seed);
  const v1=play(i,false,stream), model=play(i,true,stream);
  const q=boundaryBatchValues(binary,[v1.card,model.card],4);
  assert.equal(q.denominator,D);
  const [a,b]=q.numerators;
  if(!model.changes.length) {
    assert.deepEqual(model.card,v1.card);
    assert.equal(a,b);
  }
  rows.push({seed,eligible:model.eligible,changes:model.changes,base:String(a),model:String(b),
    gain:Number(b-a)/Number(D)});
}
console.log(JSON.stringify({first,n,lo,hi,scenarioFirst,rows}));
