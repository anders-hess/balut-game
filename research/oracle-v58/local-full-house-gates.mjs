import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {calcTotals} from '../../src/logic/scoring.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore} from './rollout-screen.mjs';
import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
import {expanded} from './local-two-roll-zero-risk.mjs';
import {choose} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const cfg={games:4096,workers:8,tail:7,base:930101000};
const den=7776n**BigInt(3*cfg.tail);
const windows={middle:[12,21],spareHouse:[12,21],immediateNumber:[12,21]};
const modes=["baseline","middle","spareHouse","immediateNumber","v1"];
const numbers=['fours','fives','sixes'];
function play(stream,mode,guide){
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const switches=[];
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
        const win=windows[mode],idx=numbers.indexOf(b.category);
        if(win&&turnsRemaining>=win[0]&&turnsRemaining<=win[1]&&idx>=0
          &&b.smallPoints>=2*(4+idx)&&!card.fullHouse.includes(0)){
          const row=card[b.category],slots=row.filter(v=>v===null).length;
          const gap=BIG_POINT_RULES[b.category].threshold-row.reduce((s,v)=>s+(v??0),0);
          const q=bpivScoreNow('fullHouse',currentDice,card,turnsRemaining);
          if(q?.smallPoints>0&&gap>0&&gap<=slots*5*(4+idx)
            &&(mode!=="spareHouse"||card.fullHouse.filter(v=>v===null).length>=2)
            &&(mode!=="immediateNumber"||b.smallPoints>=gap)){
            const c={type:'SCORE_NOW',category:'fullHouse',smallPoints:q.smallPoints};
            switches.push([turnsRemaining,actionId(b),actionId(c)]);b=c;
          }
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
    const all=modes.map(mode=>play(stream,mode,guide));
    const key=x=>JSON.stringify(x.card);
    all.slice(1,-1).forEach(x=>{if(!x.switches.length)assert.equal(key(x),key(all[0]));});
    const indices=all.map(x=>{
      const {categoryTotals,totalSmall}=calcTotals(x.card);
      const k=[...CATEGORIES.map(c=>x.card[c].filter(v=>v===null).length),
        ...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
        ...['straight','fullHouse','balut'].map(c=>x.card[c].filter(v=>v>0).length),totalSmall].join(',');
      if(!cards.has(k))cards.set(k,{i:cards.size,card:x.card});
      return cards.get(k).i;
    });
    rows.push({seed,indices,switches:all.slice(1).map(x=>x.switches)});
  }
  const input=[...cards.values()].map(x=>x.card);
  const numerators=[];
  const maxBatch=Math.min(600,input.length);
  for(let j=0;j<input.length;j+=maxBatch){
    const part=input.slice(j,j+maxBatch);
    const ex=boundaryBatchValues(bin,part,cfg.tail,{mode:'shared',cap:100000,timeout:180000});
    const cold=boundaryBatchValues(bin,part.slice(0,2),cfg.tail,{mode:'cold',cap:100000});
    assert.equal(ex.denominator,den);
    assert.deepEqual(ex.numerators.slice(0,2),cold.numerators);
    numerators.push(...ex.numerators);
  }
  assert.equal(input.length,numerators.length);
  return {endpoints:input.length,cold:Math.floor(input.length/maxBatch)*2+Math.min(input.length%maxBatch,2),rows:rows.map(({indices,...r})=>({...r,values:indices.map(i=>String(numerators[i]))}))};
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
  const gap=(r,j,k)=>Number(BigInt(r.values[j])-BigInt(r.values[k]))/Number(den);
  function vs(j,k){
    const values=rows.map(r=>gap(r,j,k));
    return {...summarize(values),won:values.filter(v=>v>0).length,lost:values.filter(v=>v<0).length,tied:values.filter(v=>v===0).length};
  }
  const summary=Object.fromEntries(modes.slice(1,-1).map((m,x)=>{
    const j=x+1,changed=rows.filter(r=>r.switches[x].length);
    assert(rows.filter(r=>!r.switches[x].length).every(r=>gap(r,j,0)===0));
    return [m,{vsBaseline:vs(j,0),vsMiddle:vs(j,1),vsV1:vs(j,4),changedGames:changed.length,switches:changed.reduce((s,r)=>s+r.switches[x].length,0),
      changedMean:summarize(changed.map(r=>gap(r,j,0))),
      worst:changed.map(r=>({seed:r.seed,gap:gap(r,j,0),switches:r.switches[x]})).sort((a,b)=>a.gap-b.gap).slice(0,4)}];
  }));
  console.log(JSON.stringify({cfg,windows,denominator:String(den),summary,frozenBaselineVsV1:vs(0,4),endpoints:chunks.reduce((s,c)=>s+c.endpoints,0),cold:chunks.reduce((s,c)=>s+c.cold,0)},null,2));
}
