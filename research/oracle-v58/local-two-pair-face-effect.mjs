import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calcTotals} from '../../src/logic/scoring.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {expanded} from './local-two-roll-zero-risk.mjs';
import {choose} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const cfg={controlSeed:935801000,workers:8,tail:7,reps:64,targetReps:128};
const den=7776n**21n;
const {guide}=cachedV1Guide(1024);
function next(p){
  const a=guide(p);
  if(a.type!=='SCORE_NOW'||p.turnsRemaining<8||p.turnsRemaining>11)return expanded(p,a);
  const c=choose(p,a,0,1);
  return actionId(c)!==actionId(a)?c:slotOption(p,a,true);
}


function scan(){
  const {rows}=JSON.parse(readFileSync(new URL('./local-two-pairs-last-slot-retest.json',import.meta.url)));
  const eligible=rows.filter(r=>[2,4,5].includes(r.dice.find(v=>r.dice.filter(x=>x===v).length===1)));
  assert(eligible.some(r=>r.seed===935402737));
  return eligible.map((r,id)=>{
    const fifth=r.dice.find(v=>r.dice.filter(x=>x===v).length===1), low=r.pairs[0];
    const dice=n=>r.dice.map(x=>x===low?n:x);
    const p={scorecard:r.scorecard,currentDice:r.dice,rollsRemaining:0,turnsRemaining:r.turnsRemaining};
    return {p,id,low,fifth,seed:r.seed,group:r.group,reps:r.seed===935402737?cfg.targetReps:cfg.reps,
      variants:[[p,[6,6]], [{...p,currentDice:dice(1)},[1,1,6,6]],[{...p,currentDice:dice(3)},[3,3,6,6]]]};
  });
}
const key=card=>{
  const {categoryTotals,totalSmall}=calcTotals(card);
  return [...CATEGORIES.map(c=>card[c].filter(v=>v===null).length),
    ...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
    ...['straight','fullHouse','balut'].map(c=>card[c].filter(v=>v>0).length),totalSmall].join(',');
};

function bench(bin,roots){
  let endpoints=0,coldCount=0;
  const rows=roots.map(r=>{
    const legal=r.variants.map(([stop,held])=>{
      const pattern=applyReroll(stop.currentDice,held,Array(5).fill(0));
      const n=5-held.length;
      const outcomes=Array.from({length:6**n},(_,i)=>{
        let k=i;
        const p={...stop,currentDice:pattern.map(x=>{if(x)return x;const v=k%6+1;k=Math.floor(k/6);return v;})};
        assert.equal(k,0);
        return {p,a:next(p)};
      });
      return outcomes;
    });
    assert.deepEqual(legal.map(a=>a.length),[216,6,6]);
    const stats=legal.map(group=>({
      fullHouses:group.filter(({p})=>new Set(p.currentDice).size===2&&[...new Set(p.currentDice)].every(v=>p.currentDice.filter(x=>x===v).length>=2)).length,
      baluts:group.filter(({p})=>new Set(p.currentDice).size===1).length,
      size:group.length,scoreCategories:group.reduce((a,{a:s})=>({...a,[s.category]:(a[s.category]??0)+1}),{})}));
    assert.deepEqual(stats.map(x=>[x.fullHouses,x.baluts]),[[20,1],[2,0],[2,0]]);
    const coalesced=legal.map(group=>{
      const after=new Map();
      for(const {p,a} of group){
        const k=JSON.stringify(applyScore(p.scorecard,p.currentDice,a));
        if(!after.has(k))after.set(k,{p,a,w:0});
        after.get(k).w++;
      }
      assert.equal([...after.values()].reduce((s,x)=>s+x.w,0),group.length);
      return [...after.values()];
    });
    const cards=new Map();
    function intern(card){
      const k=key(card);
      if(!cards.has(k))cards.set(k,{index:cards.size,card});
      return cards.get(k).index;
    }
    const qs=Array.from({length:r.reps},(_,i)=>{
      const stream=fairRollStream(cfg.controlSeed+r.id*1024+i);
      return coalesced.map(group=>group.map(({p,a,w})=>[intern(suffixBoundary(p,a,stream,cfg.tail,next)),BigInt(w)]));
    });
    const input=[...cards.values()].map(x=>x.card),nums=[];
    for(let i=0;i<input.length;i+=72){
      const batch=input.slice(i,i+72);
      const ex=boundaryBatchValues(bin,batch,cfg.tail,{mode:'shared',cap:100000,timeout:180000});
      const cold=boundaryBatchValues(bin,batch.slice(0,1),cfg.tail,{mode:'cold',cap:100000,timeout:180000});
      assert.equal(ex.denominator,den);assert.equal(ex.numerators[0],cold.numerators[0]);
      endpoints+=batch.length;coldCount++;nums.push(...ex.numerators);
    }
    const sum=oids=>oids.reduce((n,[i,w])=>n+w*nums[i],0n);
    const avg=(v,m)=>Number(v)/Number(BigInt(m)*den);
    const diff1=[],diff3=[],interaction=[];
    for(const [one,both1,both3] of qs){
      const o=sum(one),h1=sum(both1),h3=sum(both3);
      diff1.push(avg(o-36n*h1,216));diff3.push(avg(o-36n*h3,216));
      interaction.push(avg(h3-h1,6));
    }
    const boards=r.variants.map(([p])=>p.currentDice);
    assert.deepEqual(applyReroll(boards[1],[6,6],Array(5).fill(0)),applyReroll(boards[2],[6,6],Array(5).fill(0)));
    return {id:r.id,seed:r.seed,reps:r.reps,group:r.group,low:r.low,fifth:r.fifth,turnsRemaining:r.p.turnsRemaining,
      scorecard:r.p.scorecard,boards,stats,dropOnes:summarize(diff1),dropThrees:summarize(diff3),
      retainThreesMinusOnes:summarize(interaction)};
  });
  return {rows,endpoints,coldCount};
}
if(!isMainThread)parentPort.postMessage(bench(...workerData));
else{
  const roots=scan();
  const bin=process.argv[2];assert(bin);
  console.error(JSON.stringify({seeds:roots.map(r=>r.seed)}));
  const chunks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[bin,roots.filter((r,i)=>i%cfg.workers===w)]});
    worker.once('message',resolve);worker.once('error',reject);worker.once('exit',c=>{if(c)reject(Error('worker '+c));});
  })));
  const rows=chunks.flatMap(c=>c.rows).sort((a,b)=>a.id-b.id);
  assert.equal(rows.length,roots.length);
  console.log(JSON.stringify({cfg,rows,
    endpoints:chunks.reduce((s,c)=>s+c.endpoints,0),cold:chunks.reduce((s,c)=>s+c.coldCount,0)},null,2));
}
