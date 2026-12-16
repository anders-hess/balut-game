import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {calcTotals} from '../../src/logic/scoring.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {expanded} from './local-two-roll-zero-risk.mjs';
import {choose} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const cfg={prefixSeed:934301000,controlSeed:934401000,games:3072,workers:8,tail:7,reps:96,perStratum:4};
const den=7776n**21n;
const {guide}=cachedV1Guide(1024);
function next(p){
  const a=guide(p);
  if(a.type!=='SCORE_NOW'||p.turnsRemaining<8||p.turnsRemaining>11)return expanded(p,a);
  const c=choose(p,a,0,1);
  return actionId(c)!==actionId(a)?c:slotOption(p,a,true);
}
const cats=['choice','sixes'];
const room=(card,c)=>card[c].filter(x=>x===null).length;
const scored=(card,c)=>card[c].reduce((s,v)=>s+(v??0),0);
function state(card,c){
  const gap=BIG_POINT_RULES[c].threshold-scored(card,c), slots=room(card,c);
  return {gap,slots,slack:30*slots-gap,attainable:gap<=30*slots,closed:gap<=0};
}
function scan(){
  const groups={}, firsts={opening:0,middle:0}, shared=[];
  for(let i=0;i<cfg.games;i++){
    const seed=cfg.prefixSeed+i,stream=fairRollStream(seed),seen=new Set();
    let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
    for(let turn=0;turn<17;turn++){
      const turnsRemaining=28-turn;let currentDice=stream[turn][0];
      const phase=turnsRemaining>=22?'opening':'middle';
      for(let j=0;j<3;j++){
        const p={scorecard,currentDice,rollsRemaining:2-j,turnsRemaining},a=next(p);
        if(a.type==='SCORE_NOW'){
          const b=guide(p);
          if(a.category==='choice'&&b.type==='SCORE_NOW'&&b.category==='sixes'&&!seen.has(phase)){
            seen.add(phase);firsts[phase]++;
            const before=cats.map(c=>state(scorecard,c));
            const pairs=[a,b].map(x=>cats.map(c=>state(applyScore(scorecard,currentDice,x),c)));
            assert.deepEqual(pairs[0][1],before[1]);assert.deepEqual(pairs[1][0],before[0]);
            const kills=[0,1].map(k=>before[k].attainable&&!pairs[k][k].attainable);
            const banks=[0,1].map(k=>!before[k].closed&&pairs[k][k].closed);
            const shape=kills[0]?(kills[1]?'both-kill':'choice-kills'):(kills[1]?'sixes-kills':'neither-kills');
            const onlyClose=banks[0]!==banks[1]?(banks[0]?'choice-banks':'sixes-banks'):null;
            const group=phase+':'+(onlyClose??shape);
            const hash=Math.imul(seed^(turn*137),0x9e3779b1)>>>0;
            (groups[group]??=[]).push({p,seed,a,b,phase,shape,group,banks,before,pairs,hash});
          }
          scorecard=applyScore(scorecard,currentDice,a);break;
        }
        assert(j<2);currentDice=applyReroll(currentDice,a.held,stream[turn][j+1]);
      }
    }
    if(seen.size===2)shared.push(seed);
  }
  const roots=[],cohort={},used=new Set();
  for(const [g,pool] of Object.entries(groups).sort(([a],[b])=>a.localeCompare(b))){
    cohort[g]=pool.length;
    const sampled=pool.sort((a,b)=>a.hash-b.hash).filter(r=>!used.has(r.seed)).slice(0,cfg.perStratum);
    for(const r of sampled){used.add(r.seed);roots.push({...r,id:roots.length,reps:cfg.reps});}
  }
  assert.equal(roots.length,used.size);
  assert.equal(Object.values(cohort).reduce((a,b)=>a+b,0),firsts.opening+firsts.middle);
  return {roots,firsts,cohort,bothPhases:shared.length};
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
    const qs=Array.from({length:r.reps},(_,i)=>{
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

    return {seed:r.seed,group:r.group,shape:r.shape,phase:r.phase,turnsRemaining:r.p.turnsRemaining,
      scorecard:r.p.scorecard,dice:r.p.currentDice,rollsRemaining:r.p.rollsRemaining,
      scores:actions.map(a=>a.smallPoints),banks:r.banks,before:r.before,after:r.pairs,difference};
  });
  return {rows,endpoints,coldCount};
}
if(!isMainThread)parentPort.postMessage(bench(...workerData));
else{
  const {roots,firsts,cohort,bothPhases}=scan();
  const bin=process.argv[2];assert(bin);
  console.error(JSON.stringify({cohort,seeds:roots.map(r=>r.seed)}));
  const chunks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[bin,roots.filter((r,i)=>i%cfg.workers===w)]});
    worker.once('message',resolve);worker.once('error',reject);worker.once('exit',c=>{if(c)reject(Error('worker '+c));});
  })));
  const rows=chunks.flatMap(c=>c.rows);
  assert.equal(rows.length,roots.length);
  console.log(JSON.stringify({cfg,firsts,bothPhases,cohort,rows,
    endpoints:chunks.reduce((s,c)=>s+c.endpoints,0),cold:chunks.reduce((s,c)=>s+c.coldCount,0)},null,2));
}
