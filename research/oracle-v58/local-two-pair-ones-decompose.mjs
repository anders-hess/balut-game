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

const cfg={controlSeed:936301000,workers:8,tail:7,reps:96};
const den=7776n**21n;
const {guide}=cachedV1Guide(1024);
function next(p){
  const a=guide(p);
  if(a.type!=='SCORE_NOW'||p.turnsRemaining<8||p.turnsRemaining>11)return expanded(p,a);
  const c=choose(p,a,0,1);
  return actionId(c)!==actionId(a)?c:slotOption(p,a,true);
}

function sixBand(card){
  const gap=78-card.sixes.reduce((s,v)=>s+(v??0),0),slots=card.sixes.filter(v=>v===null).length;
  return !slots||gap<=0||gap>30*slots?'settled':gap<=30?'near':'far';
}
function scan(){
  const data=JSON.parse(readFileSync(new URL('./local-two-pair-ones-fullgame-results.json',import.meta.url)));
  const single=data.affected.filter(([, ,switches])=>switches.length===1);
  assert(single.every((r,i)=>i===0||r[1]>=single[i-1][1]));
  const diagnostic=[936105759,936109173,936112969,936123088].map(seed=>single.find(r=>r[0]===seed));
  const unfamiliar=single.filter(([seed,,[[t,,fh,six]]])=>t===12&&six.filter(v=>v===null).length===2&&
    six.reduce((a,b)=>a+(b??0),0)>=18&&six.reduce((a,b)=>a+(b??0),0)<48&&
    !diagnostic.some(r=>r[0]===seed)).sort((a,b)=>a[0]-b[0]).slice(0,4);
  const selected=[...diagnostic,...unfamiliar];
  assert(diagnostic.every(Boolean));
  assert.equal(selected.length,cfg.workers);
  const roots=selected.map(([seed,trajectoryDelta,[observed]],id)=>{
    const stream=fairRollStream(seed);
    let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
    for(let turn=0;turn<17;turn++){
      const turnsRemaining=28-turn;let currentDice=stream[turn][0];
      for(let j=0;j<3;j++){
        const p={scorecard,currentDice,rollsRemaining:2-j,turnsRemaining},a=guide(p),step=next(p);
        if(j===1&&turnsRemaining<=21&&scorecard.fullHouse.filter(v=>v===null).length===1&&!scorecard.fullHouse.includes(0)
            &&currentDice.filter(x=>x===1).length===2&&currentDice.filter(x=>x===6).length===2
            &&a.type==='REROLL'&&a.held.slice().sort((x,y)=>x-y).join(',')==='1,1,6,6'){
          assert.deepEqual([turnsRemaining,currentDice,scorecard.fullHouse,scorecard.sixes],observed);
          return {p,id,reps:cfg.reps,seed,trajectoryDelta,one:[6,6],both:[1,1,6,6],mode:sixBand(scorecard),group:id<4?'diagnostic':'matched',pairs:[1,6]};
        }
        if(step.type==='SCORE_NOW'){scorecard=applyScore(scorecard,currentDice,step);break;}
        assert(j<2);currentDice=applyReroll(currentDice,step.held,stream[turn][j+1]);
      }
    }
    throw Error('Could not reconstruct switch for '+seed);
  });
  return {roots};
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
    const stop={...r.p,rollsRemaining:0};
    const legal=[r.one,r.both].map(held=>{
      const pattern=applyReroll(stop.currentDice,held,Array(5).fill(0));
      const n=5-held.length;
      const outcomes=Array.from({length:6**n},(_,i)=>{
        let k=i;
        const p={...stop,currentDice:pattern.map(x=>{if(x)return x;const v=k%6+1;k=Math.floor(k/6);return v;})};
        assert.equal(k,0);
        const a=next(p); return {p,a,label:a.smallPoints===0?'scratch':a.category};
      });
      return outcomes;
    });
    assert.deepEqual(legal.map(a=>a.length),[216,6]);
    const stats=legal.map(group=>({
      fullHouses:group.filter(({p})=>new Set(p.currentDice).size===2&&[...new Set(p.currentDice)].every(v=>p.currentDice.filter(x=>x===v).length>=2)).length,
      baluts:group.filter(({p})=>new Set(p.currentDice).size===1).length,
      size:group.length,scoreCategories:group.reduce((a,{a:s})=>({...a,[s.category]:(a[s.category]??0)+1}),{})}));
    assert.deepEqual(stats.map(x=>[x.fullHouses,x.baluts]),[[20,1],[2,0]]);
    const coalesced=legal.map(group=>{
      const after=new Map();
      for(const {p,a,label} of group){
        const k=JSON.stringify(applyScore(p.scorecard,p.currentDice,a));
        if(!after.has(k))after.set(k,{p,a,label,w:0});
        assert.equal(after.get(k).label,label); after.get(k).w++;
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
      return coalesced.map(group=>group.map(({p,a,w,label})=>[intern(suffixBoundary(p,a,stream,cfg.tail,next)),BigInt(w),label]));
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
    const exactToBP=(n,d)=>Number(n)/Number(d*den);
    const labels=[...new Set(legal.flatMap(g=>g.map(x=>x.label)))].sort();
    const experiences=qs.map(([one,both])=>{
      // Per-prefix anchor: expected final score of keeping both pairs.
      // Anchor cancels across all labels; split sums reconstruct overall delta.
      const denP=1296n, anchor6=sum(both), parts={};
      const delta=sum(one)-36n*anchor6;
      for(const label of labels){
        const byLabel=xs=>xs.filter(x=>x[2]===label);
        const centered=xs=>byLabel(xs).reduce((n,[i,w])=>n+w*(6n*nums[i]-anchor6),0n);
        parts[label]=centered(one)-36n*centered(both);
      }
      assert.equal(Object.values(parts).reduce((n,x)=>n+x,0n),6n*delta);
      return {delta:exactToBP(delta,216n),parts:Object.fromEntries(labels.map(k=>[k,exactToBP(parts[k],denP)]))};
    });
    const difference=summarize(experiences.map(x=>x.delta));
    const attribution=Object.fromEntries(labels.map(label=>[label,{
      dropCount:legal[0].filter(x=>x.label===label).length,
      bothCount:legal[1].filter(x=>x.label===label).length,
      contribution:summarize(experiences.map(x=>x.parts[label]))
    }]));
    return {id:r.id,seed:r.seed,trajectoryDelta:r.trajectoryDelta,reps:r.reps,group:r.group,sixBand:r.mode,pairs:r.pairs,uniqueAfterstates:coalesced.map(g=>g.length),turnsRemaining:r.p.turnsRemaining,scorecard:r.p.scorecard,
      dice:r.p.currentDice,stats,difference,attribution};
  });
  return {rows,endpoints,coldCount};
}
if(!isMainThread)parentPort.postMessage(bench(...workerData));
else{
  const {roots}=scan();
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
