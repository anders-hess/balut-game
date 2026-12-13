import assert from 'node:assert/strict';
import { isMainThread,parentPort,Worker,workerData } from 'node:worker_threads';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calcTotals } from '../../src/logic/scoring.js';
import { boundaryBatchValues } from './boundary-batch-values.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { applyReroll,fairRollStream,summarize } from './paired-benchmark.mjs';
import { actionId,applyScore } from './rollout-screen.mjs';
import { slotOption } from './local-slot-option.mjs';

const flexible=isMainThread?process.argv[3]==="flexible":workerData[2];
const replication=isMainThread?process.argv[4]==="replication":workerData[3];
const cfg={flexible,replication,base:replication?921301000:921201000,games:replication?4096:2048,workers:8,tail:7,opening:[22,24],midgame:[15,18],cap:100000};
const modes=['v1','opening','midgame','combined'];
const D=7776n**BigInt(3*cfg.tail);
function allowed(t,mode){return ['opening','midgame'].some(p=>(mode===p||mode==='combined')&&t>=cfg[p][0]&&t<=cfg[p][1]);}
function allowsType(a,b){return a.smallPoints>0&&b.smallPoints>0;}
assert(allowsType({smallPoints:4},{smallPoints:6}));
assert(!allowsType({smallPoints:0},{smallPoints:24}));
assert(!allowsType({smallPoints:13},{smallPoints:0}));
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
        const proposed=allowed(turnsRemaining,mode)?slotOption(p,base,cfg.flexible):base;
        const from=actionId(base),to=actionId(proposed);
        const choice=from!==to&&allowsType(base,proposed)?proposed:base;
        if(choice!==base)switches.push([turnsRemaining,from,to]);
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
    const keys=v.map(x=>key(x.card));
    const indices=v.map(({card},j)=>{
      if(keys.every(k=>k===keys[0]))return -1;
      const k=key(card);
      if(!entries.has(k))entries.set(k,{card,i:entries.size});
      return entries.get(k).i;
    });
    rows.push({seed,indices,switches:v.map(z=>z.switches)});
  }
  const q=entries.size?boundaryBatchValues(bin,[...entries.values()].map(x=>x.card),cfg.tail,{mode:'shared',cap:cfg.cap,timeout:180000}):{denominator:D,numerators:[]};
  assert.equal(q.denominator,D);
  return {unique:entries.size,rows:rows.map(({indices,...r})=>({...r,
    deltas:indices.slice(1).map(j=>j<0?"0":String(q.numerators[j]-q.numerators[indices[0]]))}))};
}
function stats(rows){
  assert.equal(rows.length,cfg.games); assert(rows.every((r,i)=>r.seed===cfg.base+i),"unexpected seed block");
  for(const row of rows){
    assert.equal(row.switches[0].length,0);
    row.switches.slice(1).forEach((xs,i)=>{
      assert(xs.every(([t,a,b])=>allowed(t,modes[i+1])&&a!==b&&[a,b].every(v=>/^score:(fours|fives|sixes):[1-9]\d*$/.test(v))));
      if(!xs.length)assert.equal(row.deltas[i],'0');
    });
  }
  return Object.fromEntries(modes.slice(1).map((mode,i)=>{
    const x=rows.map(r=>Number(BigInt(r.deltas[i]))/Number(D)),changes=rows.filter(r=>r.switches[i+1].length);
    const counts={};
    for(const r of changes)for(const [,a,b] of r.switches[i+1])counts[a+' → '+b]=(counts[a+' → '+b]??0)+1;
    return [mode,{changedGames:changes.length,switches:changes.reduce((s,r)=>s+r.switches[i+1].length,0),
      won:x.filter(v=>v>0).length,lost:x.filter(v=>v<0).length,tied:x.filter(v=>v===0).length,
      gaps:summarize(x),worst:rows.map((r,j)=>({seed:r.seed,gap:x[j],switches:r.switches[i+1]})).filter(r=>r.gap<0).sort((a,b)=>a.gap-b.gap).slice(0,3),topSwitches:Object.entries(counts).sort(([a,x],[b,y])=>y-x||a.localeCompare(b)).slice(0,8)}];
  }));
}
if(!isMainThread)parentPort.postMessage(block(workerData[0],workerData[1]));
else{
  assert(process.argv[2]);
  const chunks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((res,rej)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[process.argv[2],w,flexible,replication]});
    worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=chunks.flatMap(c=>c.rows).sort((a,b)=>a.seed-b.seed);
  const blocks=Array.from({length:cfg.games/512},(_,i)=>{
    const rs=rows.slice(512*i,512*(i+1));
    return {firstSeed:rs[0].seed,games:rs.length,sums:modes.slice(1).map((_,j)=>String(rs.reduce((s,r)=>s+BigInt(r.deltas[j]),0n)))};
  });
  const summary=stats(rows);
  for(const [j,key] of modes.slice(1).entries()){
    const sum=blocks.reduce((s,b)=>s+BigInt(b.sums[j]),0n);
    assert(Math.abs(Number(sum)/Number(D)/rows.length-summary[key].gaps.mean)<1e-12);
  }
  const x=(r,j)=>BigInt(r.deltas[j]);
  const comparison=Object.fromEntries([
    ['combinedMinusOpening',r=>x(r,2)-x(r,0)],['combinedMinusMidgame',r=>x(r,2)-x(r,1)],
    ['interaction',r=>x(r,2)-x(r,0)-x(r,1)],
  ].map(([label,f])=>[label,summarize(rows.map(r=>Number(f(r))/Number(D)))]));
  const incidence=rows.reduce((s,r)=>{
    for(const [t,a,b] of r.switches[3]){
      const k=(t>=22?'opening':'midgame')+'/'+(a.split(':')[1]+'→'+b.split(':')[1]);
      s[k]=(s[k]??0)+1;
    }
    return s;
  },{});
  console.log(JSON.stringify({cfg,comparison,incidence,paired:rows.map(r=>r.deltas),unique:chunks.reduce((s,c)=>s+c.unique,0),denominator:String(D),summary,blocks},null,2));
}
