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

const cfg={prefixSeed:935601000,controlSeed:935701000,games:4096,workers:8,tail:7,reps:48,targetReps:160,perStratum:3};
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
  const pools={}, counts={}, freq={};
  for(let i=0;i<cfg.games;i++){
    const seed=cfg.prefixSeed+i,stream=fairRollStream(seed),seen=new Set(),first=new Set();
    let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
    for(let turn=0;turn<17;turn++){
      const turnsRemaining=28-turn;let currentDice=stream[turn][0];
      const phase=turnsRemaining>=22?'opening':'middle';
      for(let j=0;j<3;j++){
        const p={scorecard,currentDice,rollsRemaining:2-j,turnsRemaining},a=guide(p),step=next(p);
        if(j===1&&turnsRemaining<=21&&scorecard.fullHouse.filter(v=>v===null).length===1&&!scorecard.fullHouse.includes(0)){
          const pairs=[1,2,3,4,5,6].filter(f=>currentDice.filter(x=>x===f).length===2);
          if(pairs.length===2&&pairs[0]<=3&&pairs[1]===6){
            const one=[6,6],both=[pairs[0],pairs[0],...one];
            if(a.type==='REROLL'&&a.held.slice().sort((x,y)=>x-y).join(',')===both.join(',')){
              const mode=sixBand(scorecard), group='middle:'+mode;
              counts[group]=(counts[group]??0)+1;seen.add(group);
              if(!first.has(group)){
                first.add(group);
                (pools[group]??=[]).push({p,one,both,mode,seed,group,pairs,hash:Math.imul(seed^(turn*137),0x9e3779b1)>>>0});
              }
            }
          }
        }
        if(step.type==='SCORE_NOW'){scorecard=applyScore(scorecard,currentDice,step);break;}
        assert(j<2);currentDice=applyReroll(currentDice,step.held,stream[turn][j+1]);
      }
    }
    for(const g of seen)freq[g]=(freq[g]??0)+1;
  }
  const prior=JSON.parse(readFileSync(new URL('./local-two-pairs-last-roll.json',import.meta.url)));
  const old=prior.rows.find(r=>r.seed===935402737);
  assert(old);
  const p={scorecard:old.scorecard,currentDice:old.dice,rollsRemaining:1,turnsRemaining:old.turnsRemaining};
  const held=guide(p).held.slice().sort((x,y)=>x-y);
  assert.deepEqual(held,[1,1,6,6]);
  const picked=[{p,one:[6,6],both:held,pairs:[1,6],group:'original:'+sixBand(p.scorecard),
    seed:old.seed,id:0,reps:cfg.targetReps}];
  const used=new Set([old.seed]);
  for(const [g,pool] of Object.entries(pools).sort(([a],[b])=>a.localeCompare(b))){
    for(const r of pool.sort((a,b)=>a.hash-b.hash).filter(r=>!used.has(r.seed)).slice(0,cfg.perStratum)){
      used.add(r.seed);picked.push({...r,id:picked.length,reps:cfg.reps});
    }
  }
  return {roots:picked,counts,freq};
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
        return {p,a:next(p)};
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
    const difference=summarize(qs.map(([one,both])=>Number(36n*sum(both)-sum(one))/Number(216n*den)));
    return {id:r.id,seed:r.seed,reps:r.reps,group:r.group,pairs:r.pairs,uniqueAfterstates:coalesced.map(g=>g.length),turnsRemaining:r.p.turnsRemaining,scorecard:r.p.scorecard,
      dice:r.p.currentDice,stats,difference};
  });
  return {rows,endpoints,coldCount};
}
if(!isMainThread)parentPort.postMessage(bench(...workerData));
else{
  const {roots,counts,freq}=scan();
  const bin=process.argv[2];assert(bin);
  console.error(JSON.stringify({counts,freq,seeds:roots.map(r=>r.seed)}));
  const chunks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[bin,roots.filter((r,i)=>i%cfg.workers===w)]});
    worker.once('message',resolve);worker.once('error',reject);worker.once('exit',c=>{if(c)reject(Error('worker '+c));});
  })));
  const rows=chunks.flatMap(c=>c.rows).sort((a,b)=>a.id-b.id);
  assert.equal(rows.length,roots.length);
  console.log(JSON.stringify({cfg,counts,freq,rows,
    endpoints:chunks.reduce((s,c)=>s+c.endpoints,0),cold:chunks.reduce((s,c)=>s+c.coldCount,0)},null,2));
}
