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

const cfg={base:929401000,suffix:929501000,controlSeed:930001000,groups:4,perGroup:4,workers:8,tail:7,fit:16,control:192,rootLimit:2048,margin:.04};
const den=7776n**21n;
const {guide}=cachedV1Guide(1024);
function next(p){
  const a=guide(p);
  if(a.type!=='SCORE_NOW'||p.turnsRemaining<8||p.turnsRemaining>11)return expanded(p,a);
  const c=choose(p,a,0,1);
  return actionId(c)!==actionId(a)?c:slotOption(p,a,true);
}
const numbers=['fours','fives','sixes'];
const stratum=t=>t>=22?0:t>=17?1:t>=12?2:-1;
const frozen=[
  [929803559,19,'score:fives:15','score:fullHouse:27'],
  [929803347,20,'score:fours:12','score:fullHouse:16'],
  [929801094,18,'score:sixes:18','score:fullHouse:28'],
  [929801929,17,'score:fours:12','score:fullHouse:16'],
  [929702764,21,'score:fives:15','score:fullHouse:21'],
  [929702107,21,'score:fours:12','score:fullHouse:14'],
  [929702266,18,'score:fours:12','score:fullHouse:18'],
  [929701099,20,'score:fours:12','score:fullHouse:22'],
];
function select(){
  const roots=frozen.map(([seed,t,from,to],id)=>{
    const stream=fairRollStream(seed);
    let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
    for(let turn=0;turn<28-7;turn++){
      const turnsRemaining=28-turn;let currentDice=stream[turn][0];
      for(let j=0;j<3;j++){
        const p={scorecard,currentDice,rollsRemaining:2-j,turnsRemaining},a=next(p);
        if(a.type==='SCORE_NOW'){
          if(turnsRemaining===t){
            assert.equal(actionId(a),from);
            const q=bpivScoreNow('fullHouse',currentDice,scorecard,t);
            const b={type:'SCORE_NOW',category:'fullHouse',smallPoints:q.smallPoints};
            assert.equal(actionId(b),to);
            return {seed,p,a,alt:[b],id};
          }
          scorecard=applyScore(scorecard,currentDice,a);break;
        }
        assert(j<2);currentDice=applyReroll(currentDice,a.held,stream[turn][j+1]);
      }
    }
    throw Error('root not found');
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
  function phase(r,actions,offset,count){
    const cards=new Map();
    function intern(card){
      const k=key(card);
      if(!cards.has(k))cards.set(k,{index:cards.size,card});
      return cards.get(k).index;
    }
    const qs=Array.from({length:count},(_,i)=>{
      const stream=fairRollStream((offset===0?cfg.suffix:cfg.controlSeed)+r.id*1024+i);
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
    const [control]=phase(r,[r.a,...r.alt],512,cfg.control);
    const se=control.approx95?(control.approx95[1]-control.mean)/1.96:0;
    const card=r.p.scorecard,row=card[r.a.category],numberGap=BIG_POINT_RULES[r.a.category].threshold-row.reduce((s,v)=>s+(v??0),0);
    const context={dice:r.p.currentDice,rollsRemaining:r.p.rollsRemaining,numberGap,numberSlots:row.filter(v=>v===null).length,
      closesNow:numberGap<=r.a.smallPoints,houseSlots:card.fullHouse.filter(v=>v===null).length,totalSmall:calcTotals(card).totalSmall};
    return {seed:r.seed,context,turnsRemaining:r.p.turnsRemaining,from:actionId(r.a),to:actionId(r.alt[0]),control,strongUpper:control.mean+2.5*se};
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
  console.log(JSON.stringify({controlSeed:cfg.controlSeed,reps:cfg.control,rows,
    endpoints:chunks.reduce((s,c)=>s+c.endpoints,0),cold:chunks.reduce((s,c)=>s+c.coldCount,0)},null,2));
}
