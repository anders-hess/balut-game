import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calcTotals} from '../../src/logic/scoring.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore} from './rollout-screen.mjs';
import {phase} from './local-choice-quota-model.mjs';
import {expanded} from './local-two-roll-zero-risk.mjs';
import {choose} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const cfg={games:2048,workers:8,tail:7,base:926201000};
const den=7776n**BigInt(3*cfg.tail);
const windows={earlyBridge:[10,11,1],lateBridge:[8,9,1]};
const modes=['v1','combined','exactScore'];
function play(stream,mode,guide){
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const switches=[];
  for(let turn=0;turn<28-cfg.tail;turn++){
    let currentDice=stream[turn][0];
    const turnsRemaining=28-turn,h=phase(turnsRemaining);
    for(let n=0;n<3;n++){
      const p={scorecard:card,currentDice,rollsRemaining:2-n,turnsRemaining},a=guide(p);
      if(a.type==='SCORE_NOW'){
        let b=mode==='v1'?a:expanded(p,a);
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
        if(turnsRemaining===8&&mode==='combined'){
          const options=CATEGORIES.flatMap(category=>{
            const x=bpivScoreNow(category,currentDice,card,8);
            return x?[{type:'SCORE_NOW',category,smallPoints:x.smallPoints}]:[];
          });
          assert(options.some(x=>actionId(x)===actionId(b)));
          return {card:applyScore(card,currentDice,b),switches,baseline:actionId(b),
            options:options.map(x=>({action:actionId(x),card:applyScore(card,currentDice,x)})),
            rollsRemaining:p.rollsRemaining};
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
  function idx(card){
    const {categoryTotals,totalSmall}=calcTotals(card);
    const k=[...CATEGORIES.map(c=>card[c].filter(v=>v===null).length),
      ...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
      ...['straight','fullHouse','balut'].map(c=>card[c].filter(v=>v>0).length),totalSmall].join(',');
    if(!cards.has(k))cards.set(k,{i:cards.size,card});
    return cards.get(k).i;
  }
  for(let i=w;i<cfg.games;i+=cfg.workers){
    const seed=cfg.base+i,stream=fairRollStream(seed),{guide}=cachedV1Guide(512);
    const base=play(stream,'v1',guide),joint=play(stream,'combined',guide);
    rows.push({seed,v1:idx(base.card),combined:idx(joint.card),baseline:joint.baseline,
      options:joint.options.map(o=>[o.action,idx(o.card)]),rollsRemaining:joint.rollsRemaining});
  }
  const input=[...cards.values()].map(x=>x.card);
  const values=[];let coldCount=0,maxMs=0,totalMs=0;
  for(let j=0;j<input.length;j+=450){
    const part=input.slice(j,j+450),start=performance.now();
    const ex=boundaryBatchValues(bin,part,cfg.tail,{mode:'shared',cap:100000,timeout:180000});
    const ms=performance.now()-start;
    maxMs=Math.max(maxMs,ms);totalMs+=ms;
    const cold=boundaryBatchValues(bin,part.slice(0,2),cfg.tail,{mode:'cold',cap:100000});
    coldCount+=cold.numerators.length;
    assert.equal(ex.denominator,den);
    assert.deepEqual(ex.numerators.slice(0,2),cold.numerators);
    values.push(...ex.numerators);
  }
  assert.equal(input.length,values.length);
  return {endpoints:input.length,coldCount,maxMs,totalMs,rows:rows.map(r=>{
    assert.equal(values[r.combined],values[r.options.find(([id])=>id===r.baseline)[1]]);
    const [best,ind]=r.options.reduce((x,y)=>values[y[1]]>values[x[1]]?y:x,r.options.find(([id])=>id===r.baseline));
    return {seed:r.seed,baseline:r.baseline,best,rollsRemaining:r.rollsRemaining,optionCount:r.options.length,
      values:[r.v1,r.combined,ind].map(i=>String(values[i]))};
  })};
}
if(!isMainThread)parentPort.postMessage(run(...workerData));
else{
  assert(process.argv[2]);
  const start=performance.now();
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
    return {...summarize(values),won:values.filter(v=>v>0).length,lost:values.filter(v=>v<0).length,tied:values.filter(v=>v===0).length,
      min:Math.min(...values),max:Math.max(...values)};
  }
  const s=vs(2,1);assert.equal(s.lost,0);
  assert.equal(s.won,rows.filter(r=>r.best!==r.baseline).length);
  const stratum=Object.fromEntries([0,1,2].map(n=>{const rs=rows.filter(r=>r.rollsRemaining===n);
    return [n,{n:rs.length,switched:rs.filter(r=>r.baseline!==r.best).length,impact:summarize(rs.map(r=>gap(r,2,1)))}];}));
  const biggest=rows.map(r=>({...r,gain:gap(r,2,1)})).sort((a,b)=>b.gain-a.gain).slice(0,8);
  console.log(JSON.stringify({cfg,windows,modes,denominator:String(den),summary:{combinedVsV1:vs(1,0),exactVsV1:vs(2,0),exactVsCombined:s,stratum,biggest},
    options:rows.reduce((s,r)=>s+r.optionCount,0),endpoints:chunks.reduce((s,c)=>s+c.endpoints,0),cold:chunks.reduce((s,c)=>s+c.coldCount,0),
    elapsedMs:performance.now()-start,maxBatchMs:Math.max(...chunks.map(c=>c.maxMs)),summedSolverMs:chunks.reduce((s,c)=>s+c.totalMs,0)},null,2));
}
