import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {calcTotals} from '../../src/logic/scoring.js';
import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {expanded} from './local-two-roll-zero-risk.mjs';
import {choose} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const cfg={controlSeed:930201000,workers:8,tail:7,control:384};
const den=7776n**21n;
const {guide}=cachedV1Guide(1024);
function next(p){
  const a=guide(p);
  if(a.type!=='SCORE_NOW'||p.turnsRemaining<8||p.turnsRemaining>11)return expanded(p,a);
  const c=choose(p,a,0,1);
  return actionId(c)!==actionId(a)?c:slotOption(p,a,true);
}
const worst=930105094,t=20;
function replay(seed){
  const stream=fairRollStream(seed);
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  for(let turn=0;turn<=28-t;turn++){
    const turnsRemaining=28-turn;let currentDice=stream[turn][0];
    for(let j=0;j<3;j++){
      const p={scorecard,currentDice,rollsRemaining:2-j,turnsRemaining},a=next(p);
      if(a.type==='SCORE_NOW'){
        if(turnsRemaining===t){
          if(actionId(a)!=='score:fours:12'||scorecard.fullHouse.includes(0))return null;
          const q=bpivScoreNow('fullHouse',currentDice,scorecard,t);
          if(!(q?.smallPoints>0))return null;
          const gap=BIG_POINT_RULES.fours.threshold-scorecard.fours.reduce((s,v)=>s+(v??0),0);
          const slots=scorecard.fours.filter(v=>v===null).length,house=scorecard.fullHouse.filter(v=>v===null).length;
          if(gap<=0||gap>20*slots)return null;
          return {seed,p,a,alt:[{type:'SCORE_NOW',category:'fullHouse',smallPoints:q.smallPoints}],gap,slots,house};
        }
        scorecard=applyScore(scorecard,currentDice,a);break;
      }
      assert(j<2);currentDice=applyReroll(currentDice,a.held,stream[turn][j+1]);
    }
  }
  throw Error('root not found');
}
function select(){
  const target=replay(worst);assert.equal(actionId(target.alt[0]),'score:fullHouse:16');
  assert(target.house>=2&&target.gap<=12);
  const candidates=[];
  for(let s=930101000;s<930105096;s++)if(s!==worst){
    const r=replay(s);if(r)candidates.push(r);
  }
  const score=r=>8*Number((r.gap<=12)!==(target.gap<=12))+
    Math.abs(r.gap-target.gap)/4+2*Math.abs(r.house-target.house)+
    Math.abs(r.slots-target.slots)+Math.abs(r.alt[0].smallPoints-16)/2+
    Math.abs(r.p.rollsRemaining-target.p.rollsRemaining);
  const matches=candidates.sort((a,b)=>score(a)-score(b)||a.seed-b.seed).slice(0,7);
  assert.equal(matches.length,7);
  return {roots:[target,...matches].map((r,id)=>({...r,id,matchDistance:score(r)})),scanned:4096,counts:candidates.length};
}
const key=card=>{
  const {categoryTotals,totalSmall}=calcTotals(card);
  return [...CATEGORIES.map(c=>card[c].filter(v=>v===null).length),
    ...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
    ...['straight','fullHouse','balut'].map(c=>card[c].filter(v=>v>0).length),totalSmall].join(',');
};
function bench(bin,roots){
  let endpoints=0,coldCount=0;
  function phase(r,actions,count){
    const cards=new Map();
    function intern(card){
      const k=key(card);
      if(!cards.has(k))cards.set(k,{index:cards.size,card});
      return cards.get(k).index;
    }
    const qs=Array.from({length:count},(_,i)=>{
      const stream=fairRollStream(cfg.controlSeed+r.id*1024+i);
      return actions.map(a=>intern(suffixBoundary(r.p,a,stream,cfg.tail,next)));
    });
    const input=[...cards.values()].map(x=>x.card);
    const ex=boundaryBatchValues(bin,input,cfg.tail,{mode:'shared',cap:100000,timeout:180000});
    const cold=boundaryBatchValues(bin,input.slice(0,2),cfg.tail,{mode:'cold',cap:100000});
    assert.equal(ex.denominator,den);
    assert.deepEqual(ex.numerators.slice(0,2),cold.numerators);
    endpoints+=input.length;coldCount+=cold.numerators.length;
    return actions.slice(1).map((a,j)=>summarize(qs.map(q=>Number(ex.numerators[q[j+1]]-ex.numerators[q[0]])/Number(den))));
  }
  const rows=roots.map(r=>{
    const [control]=phase(r,[r.a,...r.alt],cfg.control);
    const se=control.approx95?(control.approx95[1]-control.mean)/1.96:0;
    const card=r.p.scorecard,row=card[r.a.category],numberGap=BIG_POINT_RULES[r.a.category].threshold-row.reduce((s,v)=>s+(v??0),0);
    const context={dice:r.p.currentDice,rollsRemaining:r.p.rollsRemaining,numberGap,numberSlots:row.filter(v=>v===null).length,
      closesNow:numberGap<=r.a.smallPoints,houseSlots:card.fullHouse.filter(v=>v===null).length,totalSmall:calcTotals(card).totalSmall};
    return {id:r.id,seed:r.seed,matchDistance:r.matchDistance,context,turnsRemaining:r.p.turnsRemaining,from:actionId(r.a),to:actionId(r.alt[0]),control,strongLower:control.mean-2.5*se,strongUpper:control.mean+2.5*se};
  });
  return {rows,endpoints,coldCount};
}
if(!isMainThread)parentPort.postMessage(bench(...workerData));
else{
  const {roots,scanned,counts}=select();
  const bin=process.argv[2];assert(bin);
  const chunks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[bin,roots.filter((r,i)=>i%cfg.workers===w)]});
    worker.once('message',resolve);worker.once('error',reject);worker.once('exit',c=>{if(c)reject(Error('worker '+c));});
  })));
  const rows=chunks.flatMap(c=>c.rows).sort((a,b)=>a.id-b.id);
  assert.equal(rows.length,roots.length);
  console.log(JSON.stringify({controlSeed:cfg.controlSeed,reps:cfg.control,scanned,counts,rows,
    endpoints:chunks.reduce((s,c)=>s+c.endpoints,0),cold:chunks.reduce((s,c)=>s+c.coldCount,0)},null,2));
}
