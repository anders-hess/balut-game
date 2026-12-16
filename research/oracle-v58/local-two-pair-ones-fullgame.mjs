import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calcTotals} from '../../src/logic/scoring.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore} from './rollout-screen.mjs';
import {expanded} from './local-two-roll-zero-risk.mjs';
import {choose} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const cfg={games:24576,workers:8,tail:7,base:936101000,v1Games:2048};
const den=7776n**BigInt(3*cfg.tail);
function play(stream,mode,guide){
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const switches=[];
  let eligible=false;
  for(let turn=0;turn<28-cfg.tail;turn++){
    let currentDice=stream[turn][0];
    const turnsRemaining=28-turn;
    for(let n=0;n<3;n++){
      const p={scorecard:card,currentDice,rollsRemaining:2-n,turnsRemaining},a=guide(p);
      if(a.type==='SCORE_NOW'){
        let b=mode==="v1"?a:expanded(p,a);
        if(mode!=="v1"&&turnsRemaining>=8&&turnsRemaining<=11){
          const c=choose(p,a,0,1);
          b=actionId(c)!==actionId(a)?c:slotOption(p,a,true);
        }
        card=applyScore(card,currentDice,b);
        break;
      }
      assert(n<2);
      const match=mode!=='v1'&&qualifies(p,a);
      eligible ||= match;
      if(match&&mode==='candidate'){
        switches.push({turnsRemaining,dice:currentDice,fullHouseRow:card.fullHouse,sixesRow:card.sixes,
          oldHold:a.held,newHold:[6,6]});
      }
      currentDice=applyReroll(currentDice,match&&mode==='candidate'?[6,6]:a.held,stream[turn][n+1]);
    }
  }
  return {card,switches,eligible};
}

export function qualifies(p,a){
  if(p.rollsRemaining!==1||p.turnsRemaining<12||p.turnsRemaining>21||
    a.type!=='REROLL'||!Array.isArray(a.held)||a.held.length!==4)return false;
  const counts=Array(7).fill(0);
  for(const d of p.currentDice)counts[d]++;
  const row=p.scorecard.fullHouse;
  return counts[1]===2&&counts[6]===2&&row.filter(v=>v===null).length===1&&!row.includes(0)
    &&a.held.filter(v=>v===1).length===2&&a.held.filter(v=>v===6).length===2;
}
const p={turnsRemaining:14,rollsRemaining:1,currentDice:[1,6,4,1,6],scorecard:{fullHouse:[27,19,23,null]}};
const a={type:'REROLL',held:[6,1,6,1]};
assert(qualifies(p,a));
for(const q of [{turnsRemaining:22},{turnsRemaining:11},{rollsRemaining:2},{currentDice:[1,1,1,6,6]},
  {currentDice:[3,3,4,6,6]},{scorecard:{fullHouse:[0,19,23,null]}},{scorecard:{fullHouse:[null,19,23,null]}}]){
  assert(!qualifies({...p,...q},a));
}
assert(!qualifies(p,{...a,held:[6,6]}));
assert(!qualifies(p,{...a,type:'SCORE_NOW'}));
function run(bin,w){
  const cards=new Map(),rows=[];
  for(let i=w;i<cfg.games;i+=cfg.workers){
    const seed=cfg.base+i,stream=fairRollStream(seed),{guide}=cachedV1Guide(512);
    const base=play(stream,'base',guide),candidate=base.eligible?play(stream,'candidate',guide):base;
    const v1=i<cfg.v1Games?play(stream,'v1',guide):null;
    const switches=candidate.switches;
    assert.equal(base.switches.length,0);
    assert.equal(base.eligible, switches.length>0);
    if(!switches.length)assert.deepEqual(candidate.card,base.card);
    if(!switches.length&&!v1){rows.push({seed,indices:null,switches});continue;}
    const all=[base,candidate,...v1?[v1]:[]];
    const indices=all.map(x=>{
      const {categoryTotals,totalSmall}=calcTotals(x.card);
      const k=[...CATEGORIES.map(c=>x.card[c].filter(v=>v===null).length),
        ...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
        ...['straight','fullHouse','balut'].map(c=>x.card[c].filter(v=>v>0).length),totalSmall].join(',');
      if(!cards.has(k))cards.set(k,{i:cards.size,card:x.card});
      return cards.get(k).i;
    });
    rows.push({seed,indices,switches});
  }
  const input=[...cards.values()].map(x=>x.card);
  const numerators=[];
  const maxBatch=Math.max(1,Math.min(96,input.length));
  for(let j=0;j<input.length;j+=maxBatch){
    const part=input.slice(j,j+maxBatch);
    const ex=boundaryBatchValues(bin,part,cfg.tail,{mode:'shared',cap:100000,timeout:180000});
    const cold=boundaryBatchValues(bin,part.slice(0,2),cfg.tail,{mode:'cold',cap:100000});
    assert.equal(ex.denominator,den);
    assert.deepEqual(ex.numerators.slice(0,2),cold.numerators);
    numerators.push(...ex.numerators);
  }
  assert.equal(input.length,numerators.length);
  return {endpoints:input.length,cold:Math.floor(input.length/maxBatch)*2+Math.min(input.length%maxBatch,2),rows:rows.map(({indices,...r})=>({...r,values:indices?.map(i=>String(numerators[i]))??null}))};
}
if(!isMainThread)parentPort.postMessage(run(...workerData));
else{
  assert(process.argv[2]&&cfg.base>923504000);
  const chunks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((res,rej)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[process.argv[2],w]});
    worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=chunks.flatMap(c=>c.rows).sort((a,b)=>a.seed-b.seed);
  assert.equal(rows.length,cfg.games);
  assert(rows.every((r,i)=>r.seed===cfg.base+i));
  const gap=(r,j,k)=>r.values?Number(BigInt(r.values[j])-BigInt(r.values[k]))/Number(den):0;
  function vs(sample,j,k){
    const values=sample.map(r=>gap(r,j,k));
    return {...summarize(values),won:values.filter(v=>v>0).length,lost:values.filter(v=>v<0).length,tied:values.filter(v=>v===0).length};
  }

  assert(rows.every((r,i)=>i<cfg.v1Games?r.values?.length===3:r.values===null||r.values.length===2));
  const affected=rows.filter(r=>r.switches.length),baseline=rows.slice(0,cfg.v1Games);
  assert(affected.every(r=>r.values?.length>=2));
  const ranked=affected.slice().sort((a,b)=>gap(a,1,0)-gap(b,1,0));
  const summary={candidateVsFrozen:vs(rows,1,0),candidateVsV1:vs(baseline,1,2),frozenVsV1:vs(baseline,0,2),
    candidateVsFrozenOnV1Subset:vs(baseline,1,0),incidence:affected.length,
    totalSwitches:affected.reduce((s,r)=>s+r.switches.length,0),changedOnly:affected.length?vs(affected,1,0):null,
    affected:ranked.map(r=>({seed:r.seed,delta:gap(r,1,0),switches:r.switches}))};
  console.log(JSON.stringify({cfg,denominator:String(den),summary,endpoints:chunks.reduce((s,c)=>s+c.endpoints,0),cold:chunks.reduce((s,c)=>s+c.cold,0)},null,2));
}
