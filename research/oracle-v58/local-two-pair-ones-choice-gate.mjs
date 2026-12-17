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

const cfg={games:24576,workers:8,tail:7,base:936401000,v1Games:2048};
const den=7776n**BigInt(3*cfg.tail);
function countsForChoice(p,held,guide){
  const pattern=applyReroll(p.currentDice,held,Array(5).fill(0));
  const size=6**(5-held.length);
  let count=0;
  for(let roll=0;roll<size;roll++){
    let code=roll;
    const q={...p,rollsRemaining:0,currentDice:pattern.map(x=>{
      if(x)return x; const k=code%6+1; code=Math.floor(code/6); return k;
    })};
    assert.equal(code,0);
    const v1=guide(q);
    assert.equal(v1.type,'SCORE_NOW');
    const chosen=expanded(q,v1);
    count+=Number(chosen.category==='choice'&&chosen.smallPoints>0);
  }
  return count;
}
function choiceGate(p,a,guide){
  const drop=countsForChoice(p,[6,6],guide),both=countsForChoice(p,a.held,guide);
  return {drop,both,allow:drop>36*both};
}
function play(stream,mode,guide){
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const switches=[], decisions=[];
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
      const gate=match&&mode==='gated'?choiceGate(p,a,guide):null;
      const change=match&&(mode==='candidate'||gate?.allow);
      if(gate)decisions.push({turnsRemaining,...gate});
      if(change){
        switches.push({turnsRemaining,dice:currentDice,fullHouseRow:card.fullHouse,sixesRow:card.sixes,
          oldHold:a.held,newHold:[6,6]});
      }
      currentDice=applyReroll(currentDice,change?[6,6]:a.held,stream[turn][n+1]);
    }
  }
  return {card,switches,eligible,decisions};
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
    const gated=base.eligible?play(stream,'gated',guide):base;
    const v1=i<cfg.v1Games?play(stream,'v1',guide):null;
    const switches=candidate.switches;
    assert.equal(base.switches.length,0);
    assert.equal(base.eligible, switches.length>0);
    if(!switches.length)assert.deepEqual(candidate.card,base.card);
    assert.equal(gated.eligible,base.eligible);
    assert.equal(gated.decisions.filter(x=>x.allow).length,gated.switches.length);
    if(!gated.switches.length)assert.deepEqual(gated.card,base.card);
    if(gated.decisions.every(x=>x.allow))assert.deepEqual(gated.card,candidate.card);
    if(!switches.length&&!v1){rows.push({seed,indices:null,switches});continue;}
    const all=[base,candidate,gated,...v1?[v1]:[]];
    const indices=all.map(x=>{
      const {categoryTotals,totalSmall}=calcTotals(x.card);
      const k=[...CATEGORIES.map(c=>x.card[c].filter(v=>v===null).length),
        ...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
        ...['straight','fullHouse','balut'].map(c=>x.card[c].filter(v=>v>0).length),totalSmall].join(',');
      if(!cards.has(k))cards.set(k,{i:cards.size,card:x.card});
      return cards.get(k).i;
    });
    rows.push({seed,indices,switches,gatedSwitches:gated.switches,gateDecisions:gated.decisions});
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

  assert(rows.every((r,i)=>i<cfg.v1Games?r.values?.length===4:r.values===null||r.values.length===3));
  const affected=rows.filter(r=>r.switches.length),baseline=rows.slice(0,cfg.v1Games);
  assert(affected.every(r=>r.values?.length>=2));
  const gated=affected.filter(r=>r.gatedSwitches.length);
  const excludes=affected.filter(r=>r.gateDecisions.some(x=>!x.allow));
  const ranked=affected.slice().sort((a,b)=>gap(a,2,1)-gap(b,2,1));
  const summary={candidateVsFrozen:vs(rows,1,0),gatedVsFrozen:vs(rows,2,0),gatedVsCandidate:vs(rows,2,1),
    candidateVsV1:vs(baseline,1,3),gatedVsV1:vs(baseline,2,3),frozenVsV1:vs(baseline,0,3),
    originalIncidence:affected.length,gatedIncidence:gated.length,atLeastOneExcluded:excludes.length,
    originalSwitches:affected.reduce((s,r)=>s+r.switches.length,0),
    gatedSwitches:gated.reduce((s,r)=>s+r.gatedSwitches.length,0),
    gatedVsFrozenWhenChanged:gated.length?vs(gated,2,0):null,
    gatedVsCandidateWhenExcluded:excludes.length?vs(excludes,2,1):null,
    affected:ranked.map(r=>({seed:r.seed,originalDelta:gap(r,1,0),gatedDelta:gap(r,2,0),gateDecisions:r.gateDecisions,switches:r.switches}))};
  console.log(JSON.stringify({cfg,denominator:String(den),summary,endpoints:chunks.reduce((s,c)=>s+c.endpoints,0),cold:chunks.reduce((s,c)=>s+c.cold,0)},null,2));
}
