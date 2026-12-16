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

const cfg={games:4096,workers:8,tail:7,base:934201000};
const den=7776n**BigInt(3*cfg.tail);
function play(stream,mode,guide){
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const switches=[];
  for(let turn=0;turn<28-cfg.tail;turn++){
    let currentDice=stream[turn][0];
    const turnsRemaining=28-turn;
    for(let n=0;n<3;n++){
      const p={scorecard:card,currentDice,rollsRemaining:2-n,turnsRemaining},a=guide(p);
      if(a.type==='SCORE_NOW'){
        let b=expanded(p,a);
        if(turnsRemaining>=8&&turnsRemaining<=11){
          const c=choose(p,a,0,1);
          b=actionId(c)!==actionId(a)?c:slotOption(p,a,true);
        }
        const opening=turnsRemaining>=22&&a.category==='sixes'&&b.category==='choice';
        const middle=turnsRemaining>=12&&turnsRemaining<=21&&a.category==='sixes'&&b.category==='choice';
        if((opening&&['opening','both'].includes(mode))||(middle&&['middle','both'].includes(mode))){
          switches.push([turnsRemaining,a.category,b.category]);
          b=a;
        }
        card=applyScore(card,currentDice,b);
        break;
      }
      assert(n<2);
      currentDice=applyReroll(currentDice,a.held,stream[turn][n+1]);
    }
  }
  return {card,switches};
}
function run(bin,w){
  const cards=new Map(),rows=[];
  for(let i=w;i<cfg.games;i+=cfg.workers){
    const seed=cfg.base+i,stream=fairRollStream(seed),{guide}=cachedV1Guide(512);
    const all=['base','opening','middle','both'].map(mode=>play(stream,mode,guide));
    const switches=all.slice(1).map(x=>x.switches);
    assert.equal(all[0].switches.length,0);
    for(const arm of all.slice(1))if(!arm.switches.length)assert.deepEqual(arm.card,all[0].card);
    if(switches.every(x=>x.length===0)){rows.push({seed,indices:null,switches});continue;}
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
  assert(rows.every(r=>r.values===null||r.values.length===4));
  const names=['opening','middle','both'];
  const summary=Object.fromEntries(names.map((name,i)=>{
    const changed=rows.filter(r=>r.switches[i].length);
    const sorted=changed.slice().sort((a,b)=>gap(a,i+1,0)-gap(b,i+1,0));
    return [name,{...vs(rows,i+1,0),changed:changed.length,switches:changed.reduce((s,r)=>s+r.switches[i].length,0),
      changedOnly:changed.length?vs(changed,i+1,0):null,
      best:sorted.slice(-4).reverse().map(r=>({seed:r.seed,delta:gap(r,i+1,0),switches:r.switches[i]})),
      worst:sorted.slice(0,4).map(r=>({seed:r.seed,delta:gap(r,i+1,0),switches:r.switches[i]}))}];
  }));
  summary.interaction=summarize(rows.map(r=>gap(r,3,2)-gap(r,1,0)));
  console.log(JSON.stringify({cfg,denominator:String(den),summary,endpoints:chunks.reduce((s,c)=>s+c.endpoints,0),cold:chunks.reduce((s,c)=>s+c.cold,0)},null,2));
}
