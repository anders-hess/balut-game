import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {DIST} from '../../src/logic/oracle/probabilities.js';
import {scoreCell} from '../../src/logic/oracle/scoring.js';
import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {calcTotals} from '../../src/logic/scoring.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {expanded} from './local-two-roll-zero-risk.mjs';
import {choose} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const cfg={games:2048,workers:8,tail:7,base:926501000};
const den=7776n**BigInt(3*cfg.tail);
const windows={opening:[22,28],midgame:[12,21]};
const modes=['v1','joint',...Object.keys(windows),'combined'];
const coef={minDelta:.06,maxBPIVGap:.08,maxScore:12};
const caps={fours:20,fives:25,sixes:30,choice:30};
const rollTable=DIST[5].map(({values,prob})=>({
  counts:Math.round(prob*7776),scores:CATEGORIES.map(c=>scoreCell(c,values))}));
assert.equal(rollTable.length,252);
assert.equal(rollTable.reduce((s,r)=>s+r.counts,0),7776);
function optionValue(card){
  const u=CATEGORIES.map(c=>{
    const row=card[c],holes=row.filter(x=>x===null).length;
    if(!holes)return ()=>0;
    const {type,threshold,points}=BIG_POINT_RULES[c];
    if(type==='perBalut')return s=>s>0?points:0;
    if(type==='filled')return row.includes(0)?()=>0:s=>s>0?points/holes:0;
    const gap=threshold-row.reduce((s,v)=>s+(v??0),0);
    if(gap<=0||gap>holes*caps[c])return ()=>0;
    return s=>s>0&&gap-s<=(holes-1)*caps[c]?points*Math.min(1,s/gap):0;
  });
  // Shared initial throw: only the highest utility of the open fields is usable.
  let weighted=0;
  for(const r of rollTable){
    let m=0;
    for(let k=0;k<u.length;k++)m=Math.max(m,u[k](r.scores[k]));
    weighted+=r.counts*m;
  }
  return weighted/7776;
}
const blank=()=>Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
assert.equal(optionValue(Object.fromEntries(CATEGORIES.map(c=>[c,[0,0,0,0]]))),0);
const b0=blank(),b1={...b0,balut:[0,0,0,0]};
assert(optionValue(b0)>=optionValue(b1));
function preserve(p,a){
  if(p.rollsRemaining!==0||a.smallPoints>coef.maxScore)return a;
  const old=bpivScoreNow(a.category,p.currentDice,p.scorecard,p.turnsRemaining).bpiv;
  const alternatives=CATEGORIES.flatMap(category=>{
    if(category===a.category)return [];
    const x=bpivScoreNow(category,p.currentDice,p.scorecard,p.turnsRemaining);
    if(!x||x.smallPoints>coef.maxScore||old-x.bpiv>coef.maxBPIVGap)return [];
    return [{type:'SCORE_NOW',category,smallPoints:x.smallPoints}];
  });
  if(!alternatives.length)return a;
  const baseline=optionValue(applyScore(p.scorecard,p.currentDice,a));
  let best=a,lift=coef.minDelta;
  for(const b of alternatives){
    const value=optionValue(applyScore(p.scorecard,p.currentDice,b))-baseline;
    if(value>lift){best=b;lift=value;}
  }
  return best;
}
function play(stream,mode,guide,auditTurn=null){
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const switches=[];
  for(let turn=0;turn<28-cfg.tail;turn++){
    let currentDice=stream[turn][0];
    const turnsRemaining=28-turn;
    for(let n=0;n<3;n++){
      const p={scorecard:card,currentDice,rollsRemaining:2-n,turnsRemaining},a=guide(p);
      if(a.type==='SCORE_NOW'){
        let b=mode==='v1'?a:expanded(p,a);
        if(mode!=='v1'&&turnsRemaining>=8&&turnsRemaining<=11){
          const c=choose(p,a,0,1);
          b=actionId(c)!==actionId(a)?c:slotOption(p,a,true);
        }
        const match=Object.entries(windows).find(([,w])=>turnsRemaining>=w[0]&&turnsRemaining<=w[1]);
        if(match&&(mode===match[0]||mode==='combined')){
          const revised=preserve(p,b);
          if(turnsRemaining===auditTurn)return {p,b,revised};
          if(actionId(revised)!==actionId(b))switches.push([turnsRemaining,actionId(b),actionId(revised)]);
          b=revised;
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
else if(process.argv[3]==='--audit'){
  const bin=process.argv[2];assert(bin);
  const base=926601000,reps=128;
  const cases=[
    [926502512,23,'score:fours:8','score:fives:10'],
    [926502848,15,'score:sixes:12','score:fives:10'],
  ];
  const rows=cases.map(([seed,turn,from,to],j)=>{
    const {guide}=cachedV1Guide(1024);
    const r=play(fairRollStream(seed),'combined',guide,turn);
    assert.deepEqual([actionId(r.b),actionId(r.revised)],[from,to]);
    const incumbent=p=>{
      const a=guide(p);
      if(a.type!=='SCORE_NOW'||p.turnsRemaining<8||p.turnsRemaining>11)return expanded(p,a);
      const c=choose(p,a,0,1);
      return actionId(c)!==actionId(a)?c:slotOption(p,a,true);
    };
    const queries=Array.from({length:reps},(_,i)=>{
      const stream=fairRollStream(base+1024*j+i);
      return [r.b,r.revised].map(a=>suffixBoundary(r.p,a,stream,7,incumbent));
    }).flat();
    const ex=boundaryBatchValues(bin,queries,7,{mode:'shared',cap:100000,timeout:180000});
    const cold=boundaryBatchValues(bin,queries.slice(0,2),7,{mode:'cold',cap:100000});
    assert.equal(ex.denominator,den);
    assert.deepEqual(ex.numerators.slice(0,2),cold.numerators);
    const diff=Array.from({length:reps},(_,i)=>Number(ex.numerators[2*i+1]-ex.numerators[2*i])/Number(den));
    return {seed,turn,from,to,paths:reps,meanPaired:summarize(diff)};
  });
  console.log(JSON.stringify({base,reps,rows,cold:4},null,2));
}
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
  const summary=Object.fromEntries(modes.slice(1).map((m,x)=>{
    const j=x+1,info={vsV1:vs(j,0)};
    if(j>=2)Object.assign(info,{vsJoint:vs(j,1),changedGames:rows.filter(r=>r.switches[j-2].length).length,
      switches:rows.reduce((s,r)=>s+r.switches[j-2].length,0),
      worst:rows.map(r=>({seed:r.seed,gap:gap(r,j,1),switches:r.switches[j-2]})).filter(r=>r.gap<0).sort((a,b)=>a.gap-b.gap).slice(0,3)});
    return [m,info];
  }));
  console.log(JSON.stringify({cfg,windows,coef,denominator:String(den),summary,endpoints:chunks.reduce((s,c)=>s+c.endpoints,0),cold:chunks.reduce((s,c)=>s+c.cold,0)},null,2));
}
