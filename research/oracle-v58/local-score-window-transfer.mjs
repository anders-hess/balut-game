import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calcTotals} from '../../src/logic/scoring.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore} from './rollout-screen.mjs';
import {phase} from './local-choice-quota-model.mjs';
import {fix} from './local-score-aware-hold-model.mjs';
import {choose} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const replicate=process.env.ORACLE_WINDOW_REPLICATION==='1';
const cfg={games:replicate?8192:4096,workers:8,tail:7,base:replicate?922901000:922801000};
const den=7776n**BigInt(3*cfg.tail);
const windows={first:[25,28,0],gap:[19,21,1],later:[12,14,1]};
const modes=['v1','joint',...Object.keys(windows),'combined'];
function play(stream,mode,guide){
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const switches=[];
  for(let turn=0;turn<28-cfg.tail;turn++){
    let currentDice=stream[turn][0];
    const turnsRemaining=28-turn,h=phase(turnsRemaining);
    for(let n=0;n<3;n++){
      const p={scorecard:card,currentDice,rollsRemaining:2-n,turnsRemaining},a=guide(p);
      if(a.type==='SCORE_NOW'){
        let b=mode==='v1'?a:fix(p,a);
        const match=Object.entries(windows).find(([,w])=>turnsRemaining>=w[0]&&turnsRemaining<=w[1]);
        if(match&&(mode===match[0]||mode==='combined')){
          assert.equal(h,-1);
          const c=choose(p,a,0,match[1][2]);
          const d=slotOption(p,a,true);
          b=actionId(c)!==actionId(a)?c:d;
          if(actionId(a)!==actionId(b)){
            assert(a.smallPoints>0&&b.smallPoints>0);
            switches.push([turnsRemaining,actionId(a),actionId(b)]);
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
    all.slice(2).forEach(x=>{if(!x.switches.length)assert.equal(key(x),key(all[1]));});
    const indices=all.map(x=>{
      const {categoryTotals,totalSmall}=calcTotals(x.card);
      const k=[...CATEGORIES.map(c=>x.card[c].filter(v=>v===null).length),
        ...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
        ...['straight','fullHouse','balut'].map(c=>x.card[c].filter(v=>v>0).length),totalSmall].join(',');
      if(!cards.has(k))cards.set(k,{i:cards.size,card:x.card});
      return cards.get(k).i;
    });
    rows.push({seed,indices,switches:all.slice(2).map(x=>x.switches)});
  }
  const input=[...cards.values()].map(x=>x.card);
  const numerators=[];
  const maxBatch=replicate?600:input.length;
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
  assert(process.argv[2]&&cfg.base>922701128);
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
  console.log(JSON.stringify({cfg,windows,denominator:String(den),summary,endpoints:chunks.reduce((s,c)=>s+c.endpoints,0),cold:chunks.reduce((s,c)=>s+c.cold,0)},null,2));
}
