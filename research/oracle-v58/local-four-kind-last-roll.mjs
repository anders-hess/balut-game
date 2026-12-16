import assert from 'node:assert/strict';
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

const cfg={prefixSeed:935001000,controlSeed:935101000,games:4096,workers:8,tail:7,reps:48,perStratum:4};
const den=7776n**21n;
const {guide}=cachedV1Guide(1024);
function next(p){
  const a=guide(p);
  if(a.type!=='SCORE_NOW'||p.turnsRemaining<8||p.turnsRemaining>11)return expanded(p,a);
  const c=choose(p,a,0,1);
  return actionId(c)!==actionId(a)?c:slotOption(p,a,true);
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
        if(j===1&&scorecard.balut.includes(null)){
          const face=[4,5,6].find(f=>currentDice.filter(x=>x===f).length===4);
          if(face){
            const bank=next({...p,rollsRemaining:0}),hold=Array(4).fill(face);
            assert.equal(bank.type,'SCORE_NOW');
            const mode=a.type==='SCORE_NOW'?'stop':
              a.held.length===4&&a.held.every(x=>x===face)?'chase':'other';
            const group=phase+':'+mode;
            if(bank.smallPoints>0){
              counts[group]=(counts[group]??0)+1;seen.add(group);
              if(mode!=='other'&&!first.has(group)){
                first.add(group);
                (pools[group]??=[]).push({p,bank,hold,mode,seed,group,face,hash:Math.imul(seed^(turn*137),0x9e3779b1)>>>0});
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
  const picked=[],used=new Set();
  for(const [g,pool] of Object.entries(pools).sort(([a],[b])=>a.localeCompare(b))){
    for(const r of pool.sort((a,b)=>a.hash-b.hash).filter(r=>!used.has(r.seed)).slice(0,cfg.perStratum)){
      used.add(r.seed);picked.push({...r,id:picked.length});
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
    const outcomes=Array.from({length:6},(_,i)=>{
      const p={...stop,currentDice:applyReroll(stop.currentDice,r.hold,Array(5).fill(i+1))};
      return {p,a:next(p)};
    });
    const cards=new Map();
    function intern(card){
      const k=key(card);
      if(!cards.has(k))cards.set(k,{index:cards.size,card});
      return cards.get(k).index;
    }
    const qs=Array.from({length:cfg.reps},(_,i)=>{
      const stream=fairRollStream(cfg.controlSeed+r.id*1024+i);
      return [intern(suffixBoundary(stop,r.bank,stream,cfg.tail,next)),
        ...outcomes.map(({p,a})=>intern(suffixBoundary(p,a,stream,cfg.tail,next)))];
    });
    const input=[...cards.values()].map(x=>x.card),nums=[];
    for(let i=0;i<input.length;i+=72){
      const batch=input.slice(i,i+72);
      const ex=boundaryBatchValues(bin,batch,cfg.tail,{mode:'shared',cap:100000,timeout:180000});
      const cold=boundaryBatchValues(bin,batch.slice(0,1),cfg.tail,{mode:'cold',cap:100000,timeout:180000});
      assert.equal(ex.denominator,den);assert.equal(ex.numerators[0],cold.numerators[0]);
      endpoints+=batch.length;coldCount++;nums.push(...ex.numerators);
    }
    const difference=summarize(qs.map(([s,...o])=>Number(o.reduce((n,i)=>n+nums[i],0n)-6n*nums[s])/Number(6n*den)));
    return {id:r.id,seed:r.seed,group:r.group,face:r.face,turnsRemaining:r.p.turnsRemaining,scorecard:r.p.scorecard,
      dice:r.p.currentDice,bank:r.bank,outcomes:outcomes.map(({p,a})=>[p.currentDice,a.category,a.smallPoints]),difference};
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
