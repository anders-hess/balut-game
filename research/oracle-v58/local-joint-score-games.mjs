import assert from 'node:assert/strict';
import { isMainThread,parentPort,Worker,workerData } from 'node:worker_threads';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calcTotals } from '../../src/logic/scoring.js';
import { boundaryBatchValues } from './boundary-batch-values.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { applyReroll,fairRollStream,summarize } from './paired-benchmark.mjs';
import { actionId,applyScore } from './rollout-screen.mjs';
import { slotOption } from './local-slot-option.mjs';

import { choose } from './local-choice-quota-model.mjs';

const cfg={base:921401000,games:4096,workers:8,tail:7,opening:[22,24],midgame:[15,18],cap:100000};
const windows=['opening','midgame','combined'];
const variants=['choice','number','joint'];
const modes=['v1',...windows.flatMap(window=>variants.map(variant=>window+'/'+variant))];
const D=7776n**BigInt(3*cfg.tail);
function allowed(t,mode){return ['opening','midgame'].some(p=>(mode===p||mode==='combined')&&t>=cfg[p][0]&&t<=cfg[p][1]);}
function replay(innovations,guide,mode){
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const switches=[], conflicts=[];
  const [window,variant]=mode.split('/');
  for(let turn=0;turn<28-cfg.tail;turn++){
    let currentDice=innovations[turn][0];
    const turnsRemaining=28-turn;
    for(let n=0;n<3;n++){
      const p={scorecard:card,currentDice,rollsRemaining:2-n,turnsRemaining};
      const base=guide(p);
      if(base.type==='SCORE_NOW'){
        let choice=base;
        if(allowed(turnsRemaining,window)){
          const from=actionId(base);
          const c=variant!=='number'?choose(p,base,0):base;
          const n=variant!=='choice'?slotOption(p,base,true):base;
          const ci=actionId(c),ni=actionId(n);
          assert(ci===from||(/^score:(fives|sixes):[1-9]\d*$/.test(from)&&/^score:choice:[1-9]\d*$/.test(ci)));
          assert(ni===from||[from,ni].every(v=>/^score:(fours|fives|sixes):[1-9]\d*$/.test(v)));
          choice=ci!==from?c:n;
          if(ci!==from&&ni!==from)conflicts.push([turnsRemaining,from,ci,ni]);
          if(actionId(choice)!==from)switches.push([turnsRemaining,from,actionId(choice)]);
        }
        card=applyScore(card,currentDice,choice);
        break;
      }
      assert(n<2&&base.type==='REROLL');
      currentDice=applyReroll(currentDice,base.held,innovations[turn][n+1]);
    }
  }
  return {card,switches,conflicts};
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
    v.forEach(({switches},j)=>{if(!switches.length)assert.equal(keys[j],keys[0]);});
    const indices=v.map(({card},j)=>{
      if(keys.every(k=>k===keys[0]))return -1;
      const k=key(card);
      if(!entries.has(k))entries.set(k,{card,i:entries.size});
      return entries.get(k).i;
    });
    rows.push({seed,indices,switches:v.map(z=>z.switches),conflicts:v.map(z=>z.conflicts.length)});
  }
  const q=entries.size?boundaryBatchValues(bin,[...entries.values()].map(x=>x.card),cfg.tail,{mode:'shared',cap:cfg.cap,timeout:180000}):{denominator:D,numerators:[]};
  assert.equal(q.denominator,D);
  return {unique:entries.size,rows:rows.map(({indices,...r})=>({...r,
    deltas:indices.slice(1).map(j=>j<0?"0":String(q.numerators[j]-q.numerators[indices[0]]))}))};
}

function stats(rows){
  assert.equal(rows.length,cfg.games);
  assert(rows.every((r,i)=>r.seed===cfg.base+i));
  const values=(r,j)=>BigInt(r.deltas[j]);
  const stat=f=>summarize(rows.map(r=>Number(f(r))/Number(D)));
  const summary=Object.fromEntries(modes.slice(1).map((label,j)=>{
    const x=rows.map(r=>Number(values(r,j))/Number(D));
    const sw=rows.map(r=>r.switches[j+1]);
    return [label,{gaps:stat(r=>values(r,j)),changedGames:sw.filter(z=>z.length).length,
      switches:sw.reduce((s,z)=>s+z.length,0),conflicts:rows.reduce((s,r)=>s+r.conflicts[j+1],0),
      won:x.filter(v=>v>0).length,lost:x.filter(v=>v<0).length,tied:x.filter(v=>v===0).length,
      worst:rows.map((r,i)=>({seed:r.seed,gap:x[i],switches:sw[i]})).filter(r=>r.gap<0).sort((a,b)=>a.gap-b.gap).slice(0,4)
    }];
  }));
  const contrasts=Object.fromEntries(windows.map((window,k)=>{
    const c=3*k,n=c+1,j=c+2;
    return [window,{
      jointMinusChoice:stat(r=>values(r,j)-values(r,c)),
      jointMinusNumber:stat(r=>values(r,j)-values(r,n)),
      interaction:stat(r=>values(r,j)-values(r,c)-values(r,n))
    }];
  }));
  const blocks=Array.from({length:cfg.games/512},(_,i)=>{
    const rs=rows.slice(512*i,512*(i+1));
    return {start:rs[0].seed,games:rs.length,sums:modes.slice(1).map((_,j)=>String(rs.reduce((s,r)=>s+values(r,j),0n)))};
  });
  const switchExamples=rows.filter(r=>r.conflicts[9]).slice(0,4).map(r=>({seed:r.seed,jointSwitches:r.switches[9]}));
  return {cfg,modes,denominator:String(D),summary,contrasts,blocks,switchExamples};
}
if(!isMainThread)parentPort.postMessage(block(workerData[0],workerData[1]));
else {
  assert(process.argv[2]);
  const chunks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((res,rej)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[process.argv[2],w]});
    worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=chunks.flatMap(c=>c.rows).sort((a,b)=>a.seed-b.seed);
  console.log(JSON.stringify({...stats(rows),uniqueEndpoints:chunks.reduce((s,c)=>s+c.unique,0)},null,2));
}
