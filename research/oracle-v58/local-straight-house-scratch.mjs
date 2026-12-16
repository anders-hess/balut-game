import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calcTotals,calculateScore} from '../../src/logic/scoring.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {expanded} from './local-two-roll-zero-risk.mjs';
import {choose} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const cfg={prefixSeed:932901000,controlSeed:933001000,games:1536,workers:8,tail:7,reps:64};
const den=7776n**21n;
const {guide}=cachedV1Guide(1024);
function next(p){
  const a=guide(p);
  if(a.type!=='SCORE_NOW'||p.turnsRemaining<8||p.turnsRemaining>11)return expanded(p,a);
  const c=choose(p,a,0,1);
  return actionId(c)!==actionId(a)?c:slotOption(p,a,true);
}
function scan(){
  const groups={}, counts={}, frequencies={};
  for(let i=0;i<cfg.games;i++){
    const seed=cfg.prefixSeed+i,stream=fairRollStream(seed),seen=new Set();
    let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
    for(let turn=0;turn<17;turn++){
      const turnsRemaining=28-turn;let currentDice=stream[turn][0];
      for(let j=0;j<3;j++){
        const p={scorecard,currentDice,rollsRemaining:2-j,turnsRemaining},a=next(p);
        if(a.type==='SCORE_NOW'){
          const cats=['straight','fullHouse'], phase=turnsRemaining>=22?'opening':'middle';
          if(cats.includes(a.category)&&a.smallPoints===0&&cats.every(c=>scorecard[c].includes(null)&&calculateScore(c,currentDice)===null)){
            const other=cats.find(c=>c!==a.category);
            const broken=cats.map(c=>scorecard[c].includes(0));
            const status=broken.every(Boolean)?'both-broken':broken.every(x=>!x)?'both-clean':
              scorecard[a.category].includes(0)?'incumbent-broken':'incumbent-clean';
            const group=phase+'-'+status;
            counts[group]=(counts[group]??0)+1;seen.add(group);
            const hash=Math.imul(seed^(turn*137),0x9e3779b1)>>>0;
            (groups[group]??=[]).push({seed,p,a,b:{type:'SCORE_NOW',category:other,smallPoints:0},group,hash});
          }
          scorecard=applyScore(scorecard,currentDice,a);break;
        }
        assert(j<2);currentDice=applyReroll(currentDice,a.held,stream[turn][j+1]);
      }
    }
    for(const g of seen)frequencies[g]=(frequencies[g]??0)+1;
  }
  const roots=[],used=new Set();
  for(const group of Object.keys(groups).sort()){
    let picked=0;
    for(const r of groups[group].sort((a,b)=>a.hash-b.hash)){
      if(used.has(r.seed))continue;used.add(r.seed);roots.push({...r,id:roots.length});
      if(++picked===3)break;
    }
  }
  assert(roots.length>=4);
  return {roots,counts,frequencies};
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
    const actions=[r.a,r.b], cards=new Map();
    function intern(card){
      const k=key(card);
      if(!cards.has(k))cards.set(k,{index:cards.size,card});
      return cards.get(k).index;
    }
    const qs=Array.from({length:cfg.reps},(_,i)=>{
      const stream=fairRollStream(cfg.controlSeed+r.id*1024+i);
      return actions.map(a=>intern(suffixBoundary(r.p,a,stream,cfg.tail,next)));
    });
    const input=[...cards.values()].map(x=>x.card),nums=[];
    for(let i=0;i<input.length;i+=72){
      const batch=input.slice(i,i+72);
      const ex=boundaryBatchValues(bin,batch,cfg.tail,{mode:'shared',cap:100000,timeout:180000});
      const cold=boundaryBatchValues(bin,batch.slice(0,1),cfg.tail,{mode:'cold',cap:100000,timeout:180000});
      assert.equal(ex.denominator,den);assert.equal(ex.numerators[0],cold.numerators[0]);
      endpoints+=batch.length;coldCount++;nums.push(...ex.numerators);
    }
    const difference=summarize(qs.map(([a,b])=>Number(nums[b]-nums[a])/Number(den)));
    assert.equal(calcTotals(applyScore(r.p.scorecard,r.p.currentDice,r.a)).totalSmall,
      calcTotals(applyScore(r.p.scorecard,r.p.currentDice,r.b)).totalSmall);
    return {seed:r.seed,id:r.id,group:r.group,turnsRemaining:r.p.turnsRemaining,dice:r.p.currentDice,
       from:r.a.category,to:r.b.category,straight:r.p.scorecard.straight,fullHouse:r.p.scorecard.fullHouse,difference};
  });
  return {rows,endpoints,coldCount};
}
if(!isMainThread)parentPort.postMessage(bench(...workerData));
else{
  const {roots,counts,frequencies}=scan();
  const bin=process.argv[2];assert(bin);
  console.error(JSON.stringify({counts,frequencies,seeds:roots.map(r=>r.seed)}));
  const chunks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[bin,roots.filter((r,i)=>i%cfg.workers===w)]});
    worker.once('message',resolve);worker.once('error',reject);worker.once('exit',c=>{if(c)reject(Error('worker '+c));});
  })));
  const rows=chunks.flatMap(c=>c.rows).sort((a,b)=>a.id-b.id);
  assert.equal(rows.length,roots.length);
  console.log(JSON.stringify({cfg,counts,frequencies,rows,
    endpoints:chunks.reduce((s,c)=>s+c.endpoints,0),cold:chunks.reduce((s,c)=>s+c.coldCount,0)},null,2));
}
