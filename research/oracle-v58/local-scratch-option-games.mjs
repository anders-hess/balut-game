import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore} from './rollout-screen.mjs';
import {phase} from './local-choice-quota-model.mjs';
import {fix} from './local-score-aware-hold-model.mjs';
import {scratchOption,scratchCost,targetProb,cfg as gate} from './local-scratch-option.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const cfg={games:4096,workers:8,tail:7,base:922601000,...gate};
const den=7776n**BigInt(3*cfg.tail);
const modes=['v1','joint','opening','midgame','combined'];
function play(stream,mode,guide){
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const switches=[];
  for(let turn=0;turn<28-cfg.tail;turn++){
    let currentDice=stream[turn][0];
    const turnsRemaining=28-turn,h=phase(turnsRemaining);
    for(let n=0;n<3;n++){
      const p={scorecard:card,currentDice,rollsRemaining:2-n,turnsRemaining},a=guide(p);
      let b=a;
      if(a.type==='SCORE_NOW'&&a.smallPoints===0&&
        (h===0&&(mode==='opening'||mode==='combined')||h===1&&(mode==='midgame'||mode==='combined'))){
        b=scratchOption(p,a);
        if(b!==a){
          assert.notEqual(actionId(a),actionId(b));
          const lost=scratchCost(a.category,card[a.category],turnsRemaining);
          const loss=scratchCost(b.category,card[b.category],turnsRemaining);
          assert(lost-loss>gate.categoryMinSaving);
          switches.push([turnsRemaining,actionId(a),actionId(b),lost-loss]);
        }
      }
      if(b.type==='SCORE_NOW'){
        card=applyScore(card,currentDice,mode==='v1'||b!==a?b:fix(p,b));
        break;
      }
      assert(n<2);
      currentDice=applyReroll(currentDice,b.held,stream[turn][n+1]);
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
    all.slice(2).forEach(x=>{if(!x.switches.length)assert.equal(key(x),key(all[1]));});
    const indices=all.map(x=>{
      const k=key(x);
      if(!cards.has(k))cards.set(k,{i:cards.size,card:x.card});
      return cards.get(k).i;
    });
    rows.push({seed,indices,switches:all.slice(2).map(x=>x.switches)});
  }
  const input=[...cards.values()].map(x=>x.card);
  const ex=boundaryBatchValues(bin,input,cfg.tail,{mode:'shared',cap:100000,timeout:140000});
  const cold=boundaryBatchValues(bin,input.slice(0,2),cfg.tail,{mode:'cold',cap:100000});
  assert.equal(ex.denominator,den);
  assert.deepEqual(ex.numerators.slice(0,2),cold.numerators);
  return {endpoints:input.length,rows:rows.map(({indices,...r})=>({...r,values:indices.map(i=>String(ex.numerators[i]))}))};
}
if(!isMainThread)parentPort.postMessage(run(...workerData));
else{
  assert(process.argv[2]&&cfg.base>922501000+128*32);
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
  const summary=Object.fromEntries(modes.slice(1).map((m,x)=>{
    const j=x+1,info={vsV1:vs(j,0)};
    if(j>=2)Object.assign(info,{vsJoint:vs(j,1),changedGames:rows.filter(r=>r.switches[j-2].length).length,
      switches:rows.reduce((s,r)=>s+r.switches[j-2].length,0),
      worst:rows.map(r=>({seed:r.seed,gap:gap(r,j,1),switches:r.switches[j-2]})).filter(r=>r.gap<0).sort((a,b)=>a.gap-b.gap).slice(0,3)});
    return [m,info];
  }));
  console.log(JSON.stringify({cfg,targetProb,targetDenominator:String(7776n**3n),denominator:String(den),summary,endpoints:chunks.reduce((s,c)=>s+c.endpoints,0)},null,2));
}
