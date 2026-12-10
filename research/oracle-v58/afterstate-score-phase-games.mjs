import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread,parentPort,Worker,workerData } from 'node:worker_threads';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calcTotals } from '../../src/logic/scoring.js';
import { boundaryBatchValues } from './boundary-batch-values.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { applyReroll,fairRollStream,summarize } from './paired-benchmark.mjs';
import { actionId,applyScore } from './rollout-screen.mjs';
import { pickScoring } from './afterstate-score-policy.mjs';

const pilot={base:812400000,games:768,workers:8,tail:4,opening:[22,24],midgame:[15,18],cap:100000};
const replication={...pilot,base:812410000,games:4096};
const replicate=isMainThread?process.argv[3]==='--replication':workerData[2];
const cfg=replicate?replication:pilot;
assert(pilot.base+pilot.games<=replication.base);
const modes=['v1','opening','midgame','both'],D=7776n**BigInt(3*cfg.tail);
const window=(t,p)=>t>=cfg[p][0]&&t<=cfg[p][1];
function allowed(t,mode){return ['opening','midgame'].some(p=>(mode===p||mode==='both')&&window(t,p));}
function replay(innovations,guide,mode){
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const switches=[];
  for(let turn=0;turn<28-cfg.tail;turn++){
    let currentDice=innovations[turn][0];
    const turnsRemaining=28-turn;
    for(let n=0;n<3;n++){
      const p={scorecard:card,currentDice,rollsRemaining:2-n,turnsRemaining};
      const base=guide(p);
      if(base.type==='SCORE_NOW'){
        const {choice}=allowed(turnsRemaining,mode)?pickScoring(p,base):{choice:base};
        if(actionId(choice)!==actionId(base))switches.push([turnsRemaining,actionId(base),actionId(choice)]);
        card=applyScore(card,currentDice,choice);
        break;
      }
      assert(n<2&&base.type==='REROLL');
      currentDice=applyReroll(currentDice,base.held,innovations[turn][n+1]);
    }
  }
  return {card,switches};
}
function key(card){
  const {categoryTotals,totalSmall}=calcTotals(card);
  return [...CATEGORIES.map(c=>card[c].filter(v=>v===null).length),
    ...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
    ...['straight','fullHouse','balut'].map(c=>card[c].filter(v=>v>0).length),totalSmall].join(',');
}
function block(bin,w){
  const entries=new Map(),rows=[];
  for(let i=w;i<cfg.games;i+=cfg.workers){
    const seed=cfg.base+i,stream=fairRollStream(seed),{guide}=cachedV1Guide(512);
    const v=modes.map(mode=>replay(stream,guide,mode));
    const indices=v.map(({card})=>{
      const k=key(card);
      if(!entries.has(k))entries.set(k,{card,i:entries.size});
      return entries.get(k).i;
    });
    rows.push({seed,indices,switches:v.map(z=>z.switches)});
  }
  const q=boundaryBatchValues(bin,[...entries.values()].map(x=>x.card),cfg.tail,{mode:'shared',cap:cfg.cap});
  assert.equal(q.denominator,D);
  return {unique:entries.size,rows:rows.map(({indices,...r})=>({...r,
    deltas:indices.slice(1).map(j=>String(q.numerators[j]-q.numerators[indices[0]]))}))};
}
function stats(rows){
  assert.deepEqual(rows.map(r=>r.seed),Array.from({length:cfg.games},(_,i)=>cfg.base+i));
  for(const row of rows){
    assert.equal(row.switches[0].length,0);
    row.switches.slice(1).forEach((xs,i)=>{
      assert(xs.every(([t,a,b])=>allowed(t,modes[i+1])&&a!==b));
      if(!xs.length)assert.equal(row.deltas[i],'0');
    });
  }
  return Object.fromEntries(modes.slice(1).map((mode,i)=>{
    const x=rows.map(r=>Number(BigInt(r.deltas[i]))/Number(D)),changes=rows.filter(r=>r.switches[i+1].length);
    const counts={};
    for(const r of changes)for(const [,a,b] of r.switches[i+1])counts[a+' → '+b]=(counts[a+' → '+b]??0)+1;
    return [mode,{changedGames:changes.length,switches:changes.reduce((s,r)=>s+r.switches[i+1].length,0),
      won:x.filter(v=>v>0).length,lost:x.filter(v=>v<0).length,tied:x.filter(v=>v===0).length,
      gaps:summarize(x),topSwitches:Object.entries(counts).sort(([a,x],[b,y])=>y-x||a.localeCompare(b)).slice(0,8)}];
  }));
}
if(!isMainThread)parentPort.postMessage(block(...workerData));
else if(process.argv[2]==='--frozen'){
  const f=JSON.parse(readFileSync(new URL('./afterstate-score-phase-games-results.json',import.meta.url)));
  assert.deepEqual(f.cfg,cfg);assert.deepEqual(f.summary,stats(f.rows));
  console.log('PASS: frozen phase isolation and paired exact-endpoint differences');
}else{
  const args=process.argv.slice(2);assert.deepEqual(args.slice(1),replicate?['--replication']:[]);assert(args[0]);
  const chunks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((res,rej)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[args[0],w,replicate]});
    worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=chunks.flatMap(c=>c.rows).sort((a,b)=>a.seed-b.seed);
  const report={cfg,unique:chunks.reduce((s,c)=>s+c.unique,0),summary:stats(rows)};
  if(replicate){
    const blockSize=512;
    assert.equal(rows.length%blockSize,0);
    const blocks=Array.from({length:rows.length/blockSize},(_,i)=>{
      const sample=rows.slice(i*blockSize,(i+1)*blockSize);
      return {firstSeed:sample[0].seed,games:sample.length,
        sums:modes.slice(1).map((_,j)=>String(sample.reduce((s,r)=>s+BigInt(r.deltas[j]),0n)))};
    });
    const combinedSums=Object.fromEntries(modes.slice(1).map((mode,j)=>{
      const sum=blocks.reduce((s,b)=>s+BigInt(b.sums[j]),0n);
      assert(Math.abs(Number(sum)/Number(D)/rows.length-report.summary[mode].gaps.mean)<1e-12);
      return [mode,String(sum)];
    }));
    console.log(JSON.stringify({...report,denominator:String(D),combinedSums,blocks},null,2));
  }else console.log(JSON.stringify(report,null,2).slice(0,-2)+',\n  "rows": [\n'+
    rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
