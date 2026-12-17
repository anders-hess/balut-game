import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {DIST,uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calcTotals} from '../../src/logic/scoring.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore} from './rollout-screen.mjs';
import {expanded} from './local-two-roll-zero-risk.mjs';
import {choose} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const defaults={games:24576,workers:8,tail:7,base:937301000,v1Games:2048,shift:.15};
const cfg=isMainThread?{...defaults,games:Number(process.argv[3]??defaults.games),
  base:Number(process.argv[4]??defaults.base)}:workerData[2];
assert(Number.isSafeInteger(cfg.games)&&cfg.games>=cfg.v1Games&&cfg.games<=100000);
assert(Number.isSafeInteger(cfg.base)&&cfg.base>0&&cfg.base+cfg.games<2**32);
const den=7776n**BigInt(3*cfg.tail);
function branchesFor(p,a){
  if(a.type==='SCORE_NOW')return [{dice:p.currentDice,w:36}];
  const pattern=applyReroll(p.currentDice,a.held,Array(5).fill(0));
  const n=5-a.held.length;
  assert([1,2].includes(n));
  const rows=DIST[n].map(({values,prob})=>{
    let i=0;
    const w=Math.round(prob*36);
    assert(Math.abs(prob-w/36)<1e-14);
    return {dice:pattern.map(x=>x||values[i++]),w};
  });
  assert.equal(rows.reduce((a,b)=>a+b.w,0),36);
  return rows;
}
function nominee(p,base,guide,fast){
  const stop=guide({...p,rollsRemaining:0}), memo=new Map();
  function value(dice){
    const key=dice.slice().sort((x,y)=>x-y).join('');
    if(!memo.has(key)){
      const pp={...p,rollsRemaining:0,currentDice:dice},a=guide(pp),s=expanded(pp,a);
      memo.set(key,{q:a.bpiv,route:Number(a.category==='sixes'&&s.category==='choice'&&s.smallPoints>0)});
    }
    return memo.get(key);
  }
  const target={type:'REROLL',held:[5,6,6]};
  function measure(a){
    let q=0,routes=0;
    for(const {dice,w} of branchesFor(p,a)){const v=value(dice);q+=w*v.q;routes+=w*v.route;}
    return {a,legacy:q/36,routes,value:(q+cfg.shift*routes)/36};
  }
  const c0=measure(base);
  if(fast&&measure(target).value<=c0.value+1e-10)return null;
  const options=[stop,...uniqueSubsets(p.currentDice).filter(h=>h.length===3||h.length===4)
    .map(held=>({type:'REROLL',held}))].map(measure);
  const control=options.find(x=>actionId(x.a)===actionId(base));
  assert(control&&Math.abs(control.legacy-base.bpiv)<1e-10);
  assert(options.every(x=>x.legacy<=control.legacy+1e-10));
  const best=options.reduce((b,x)=>x.value>b.value+1e-10?x:b,control);
  if(best===control||actionId(best.a)!==actionId(target))return null;
  assert(best.routes>control.routes);
  // Only rank timing/holding; both arms use frozen scorer if they stop.
  return [control,best].map(x=>({...x,a:x.a.type==='SCORE_NOW'?expanded({...p,rollsRemaining:0},x.a):x.a}));
}
function play(stream,mode,guide,check){
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const switches=[], eligible=[false,false];
  let checks=0;
  for(let turn=0;turn<28-cfg.tail;turn++){
    let currentDice=stream[turn][0];
    const turnsRemaining=28-turn,phase=turnsRemaining>=22?0:1;
    for(let n=0;n<3;n++){
      const p={scorecard:card,currentDice,rollsRemaining:2-n,turnsRemaining},a=guide(p);
      let change=false;
      if(mode!=='v1'&&turnsRemaining>=12&&n===1&&(a.type==='SCORE_NOW'||[3,4].includes(a.held.length))
        &&currentDice.includes(5)&&currentDice.filter(x=>x===6).length>=2){
        const x=nominee(p,a,guide,true);
        if(check){assert.deepEqual(x,nominee(p,a,guide,false));checks++;}
        if(x){
          eligible[phase]=true;
          change=mode==='combined'||mode===phase;
          if(change)switches.push({turnsRemaining,dice:currentDice,old:a,oldRoutes:x[0].routes,newRoutes:x[1].routes});
        }
      }
      if(a.type==='SCORE_NOW'&&!change){
        let b=mode==="v1"?a:expanded(p,a);
        if(mode!=="v1"&&turnsRemaining>=8&&turnsRemaining<=11){
          const c=choose(p,a,0,1);
          b=actionId(c)!==actionId(a)?c:slotOption(p,a,true);
        }
        card=applyScore(card,currentDice,b);
        break;
      }
      assert(n<2);
      currentDice=applyReroll(currentDice,change?[5,6,6]:a.held,stream[turn][n+1]);
    }
  }
  return {card,switches,eligible,checks};
}

function run(bin,w){
  const cards=new Map(),rows=[];
  for(let i=w;i<cfg.games;i+=cfg.workers){
    const seed=cfg.base+i,stream=fairRollStream(seed),{guide}=cachedV1Guide(512);
    const base=play(stream,'base',guide,i%97===0);
    const any=base.eligible.some(Boolean);
    const candidate=any?play(stream,'combined',guide,false):base;
    const early=base.eligible[0]?play(stream,0,guide,false):base;
    const middle=base.eligible[1]?play(stream,1,guide,false):base;
    const v1=i<cfg.v1Games?play(stream,'v1',guide,false):null;
    const switches=candidate.switches;
    assert.equal(base.switches.length,0);
    assert.equal(any, switches.length>0);
    assert.equal(base.eligible[0],early.switches.length>0);
    assert.equal(base.eligible[1],middle.switches.length>0);
    if(!base.eligible[0])assert.deepEqual(candidate.card,middle.card);
    if(!any&&!v1){rows.push({seed,indices:null,switches,checks:base.checks});continue;}
    const all=[base,candidate,early,middle,...v1?[v1]:[]];
    const indices=all.map(x=>{
      const {categoryTotals,totalSmall}=calcTotals(x.card);
      const k=[...CATEGORIES.map(c=>x.card[c].filter(v=>v===null).length),
        ...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
        ...['straight','fullHouse','balut'].map(c=>x.card[c].filter(v=>v>0).length),totalSmall].join(',');
      if(!cards.has(k))cards.set(k,{i:cards.size,card:x.card});
      return cards.get(k).i;
    });
    rows.push({seed,indices,switches,early:early.switches.length,middle:middle.switches.length,checks:base.checks});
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
if(!isMainThread)parentPort.postMessage(run(workerData[0],workerData[1]));
else{
  assert(process.argv[2]&&cfg.base>923504000);
  const chunks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((res,rej)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[process.argv[2],w,cfg]});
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

  assert(rows.every((r,i)=>i<cfg.v1Games?r.values?.length===5:r.values===null||r.values.length===4));
  const affected=rows.filter(r=>r.switches.length),baseline=rows.slice(0,cfg.v1Games);
  assert(affected.every(r=>r.values?.length>=2));
  const ranked=affected.slice().sort((a,b)=>gap(a,1,0)-gap(b,1,0));
  const summary={candidateVsFrozen:vs(rows,1,0),openingVsFrozen:vs(rows,2,0),midVsFrozen:vs(rows,3,0),
    candidateVsV1:vs(baseline,1,4),frozenVsV1:vs(baseline,0,4),
    incidence:affected.length,openingIncidence:affected.filter(r=>r.early).length,midIncidence:affected.filter(r=>r.middle).length,
    totalSwitches:affected.reduce((s,r)=>s+r.switches.length,0),changedOnly:affected.length?vs(affected,1,0):null,
    referenceChecks:rows.reduce((s,r)=>s+r.checks,0),
    affected:ranked.map(r=>({seed:r.seed,delta:gap(r,1,0),opening:gap(r,2,0),middle:gap(r,3,0),switches:r.switches}))};
  console.log(JSON.stringify({cfg,denominator:String(den),summary,endpoints:chunks.reduce((s,c)=>s+c.endpoints,0),cold:chunks.reduce((s,c)=>s+c.cold,0)},null,2));
}
