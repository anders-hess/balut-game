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

const cfg={games:8192,v1Games:2048,workers:8,tail:7,base:931701000};
const den=7776n**BigInt(3*cfg.tail);
function play(stream,mode,guide){
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const switches=[];
  for(let turn=0;turn<28-cfg.tail;turn++){
    let currentDice=stream[turn][0];
    const turnsRemaining=28-turn;
    for(let n=0;n<3;n++){
      const p={scorecard:card,currentDice,rollsRemaining:2-n,turnsRemaining},a=guide(p);
      if(mode==='bank'&&turnsRemaining>=22&&p.rollsRemaining===1&&a.type==='REROLL'&&
        a.held.length===3&&a.held.every(v=>v===5)&&currentDice.filter(v=>v===5).length===3&&
        currentDice.filter(v=>v===6).length===2&&!card.fullHouse.includes(0)){
        const q=bpivScoreNow('fullHouse',currentDice,card,turnsRemaining);
        if(q?.smallPoints===27){
          const b={type:'SCORE_NOW',category:'fullHouse',smallPoints:27};
          switches.push([turnsRemaining,actionId(a),actionId(b)]);
          card=applyScore(card,currentDice,b);break;
        }
      }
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
      currentDice=applyReroll(currentDice,a.held,stream[turn][n+1]);
    }
  }
  return {card,switches};
}
function run(bin,w){
  const cards=new Map(),rows=[];
  for(let i=w;i<cfg.games;i+=cfg.workers){
    const seed=cfg.base+i,stream=fairRollStream(seed),{guide}=cachedV1Guide(512);
    const base=play(stream,'baseline',guide),cand=play(stream,'bank',guide);
    if(!cand.switches.length)assert.deepEqual(cand.card,base.card);
    if(i>=cfg.v1Games&&!cand.switches.length){rows.push({seed,indices:null,switches:[]});continue;}
    const all=[base,cand];
    if(i<cfg.v1Games)all.push(play(stream,'v1',guide));
    const indices=all.map(x=>{
      const {categoryTotals,totalSmall}=calcTotals(x.card);
      const k=[...CATEGORIES.map(c=>x.card[c].filter(v=>v===null).length),
        ...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
        ...['straight','fullHouse','balut'].map(c=>x.card[c].filter(v=>v>0).length),totalSmall].join(',');
      if(!cards.has(k))cards.set(k,{i:cards.size,card:x.card});
      return cards.get(k).i;
    });
    rows.push({seed,indices,switches:cand.switches});
  }
  const input=[...cards.values()].map(x=>x.card);
  const numerators=[];
  const maxBatch=Math.min(240,input.length);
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
  const changed=rows.filter(r=>r.switches.length), sub=rows.filter(r=>r.seed<cfg.base+cfg.v1Games);
  assert(sub.every(r=>r.values?.length===3));
  assert(rows.filter(r=>!r.switches.length).every(r=>gap(r,1,0)===0));
  const summary={bankVsBaseline:vs(rows,1,0),changedOnly:vs(changed,1,0),
    bankVsV1:vs(sub,1,2),baselineVsV1:vs(sub,0,2),
    changed:changed.map(r=>({seed:r.seed,switches:r.switches,gap:gap(r,1,0)}))};
  console.log(JSON.stringify({cfg,denominator:String(den),summary,endpoints:chunks.reduce((s,c)=>s+c.endpoints,0),cold:chunks.reduce((s,c)=>s+c.cold,0)},null,2));
}
