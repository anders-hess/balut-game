import assert from 'node:assert/strict';
import {filledCeiling} from './filled-category-reach.mjs';
import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
import {competition} from './slot-competition.mjs';
import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';

import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {readFileSync} from 'node:fs';
import {predict} from './afterstate-score-model.mjs';
import {mix,frozen,cardFeatures} from './paired-card-value.mjs';


import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {calcTotals} from '../../src/logic/scoring.js';
const cfg={games:1024,workers:8,tail:7,prefix:942401000,gap:.25,margin:.05};
const den=7776n**21n;
const model=JSON.parse(readFileSync(new URL('./paired-card-value-results.json',import.meta.url))).models.shared;
function flexibility(card){
 let breadth=0;
 for(const cat of CATEGORIES){
  const slots=card[cat],n=slots.filter(x=>x===null).length;
  if(!n)continue;
  const rule=BIG_POINT_RULES[cat];
  if(rule.type==='sum'){
   const gap=rule.threshold-slots.reduce((a,x)=>a+(x??0),0);
   const max={fours:20,fives:25,sixes:30,choice:30}[cat];
   if(gap>0&&gap<=n*max)breadth+=1/(1+Math.exp((gap/n-.65*max)/(.15*max)));
  }else if(rule.type==='filled'&&!slots.includes(0))breadth+=.7**n;
  else if(rule.type==='perBalut')breadth+=1-.95**n;
 }
 return .5*(breadth-competition(card).reduce((a,b)=>a+b,0));
}
function proposal(p,b,guide){
  if(p.rollsRemaining!==0||p.turnsRemaining<12||actionId(guide(p))!==actionId(b))return null;
  const actions=CATEGORIES.flatMap(category=>{
    const q=bpivScoreNow(category,p.currentDice,p.scorecard,p.turnsRemaining);
    return q?[{type:'SCORE_NOW',category,...q}]:[];
  });
  const peak=positive=>Math.max(...actions.filter(a=>(a.smallPoints>0)===positive).map(a=>a.bpiv));
  const pos=peak(true),zero=peak(false);
  if(!Number.isFinite(zero)||(Number.isFinite(pos)&&Math.abs(pos-zero)>cfg.gap))return null;
  const value=a=>{
    const c=applyScore(p.scorecard,p.currentDice,a);
    return predict(model,cardFeatures(c))+flexibility(c)+.6*filledCeiling(c);
  };
  let best=b,v=value(b);
  for(const a of actions){
    if(actionId(a)===actionId(b)||!(a.smallPoints===0||b.smallPoints===0))continue;
    const candidate=value(a);
    if(candidate>v+1e-12){v=candidate;best=a;}
  }
  return {best:v>value(b)+cfg.margin?best:b};
}
function play(stream,mode,guide){
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const eligible=[0,0],switches=[];
  for(let turn=0;turn<21;turn++){
    let currentDice=stream[turn][0];
    const turnsRemaining=28-turn,phase=turnsRemaining>=22?0:1;
    for(let n=0;n<3;n++){
      const p={scorecard:card,currentDice,rollsRemaining:2-n,turnsRemaining},a=frozen(p,guide);
      if(a.type==='SCORE_NOW'){
        const candidate=proposal(p,a,guide);
        if(candidate)eligible[phase]++;
        const b=candidate&&(mode==='both'||mode===phase)?candidate.best:a;
        if(actionId(a)!==actionId(b))switches.push([phase,a.category,b.category]);
        card=applyScore(card,currentDice,b);break;
      }
      assert(n<2);
      currentDice=applyReroll(currentDice,a.held,stream[turn][n+1]);
    }
  }
  return {card,eligible,switches};
}
function run(bin,w){
  const cards=new Map(),rows=[];
  for(let i=w;i<cfg.games;i+=cfg.workers){
    const seed=cfg.prefix+i,seq=fairRollStream(seed),{guide}=cachedV1Guide(512);
    const all=['base',0,1,'both'].map(m=>play(seq,m,guide));
    const {eligible}=all[0],switches=all.slice(1).map(r=>r.switches);
    if(switches.every(s=>s.length===0)){rows.push({seed,eligible,switches});continue;}
    const indices=all.map(({card})=>{
      const {categoryTotals,totalSmall}=calcTotals(card);
      const k=[...CATEGORIES.map(c=>card[c].filter(v=>v===null).length),
        ...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
        ...['straight','fullHouse','balut'].map(c=>card[c].filter(v=>v>0).length),totalSmall].join(',');
      if(!cards.has(k))cards.set(k,{i:cards.size,card});
      return cards.get(k).i;
    });
    rows.push({seed,eligible,switches,indices});
  }
  const input=[...cards.values()].map(x=>x.card),ns=[];
  for(let j=0;j<input.length;j+=64){
    const part=input.slice(j,j+64);
    const ex=boundaryBatchValues(bin,part,7,{mode:'shared',cap:100000,timeout:180000});
    const cold=boundaryBatchValues(bin,part.slice(0,1),7,{mode:'cold',cap:100000});
    assert.equal(ex.denominator,den);assert.equal(ex.numerators[0],cold.numerators[0]);
    ns.push(...ex.numerators);
  }
  return {ends:input.length,rows:rows.map(({indices,...r})=>({...r,gaps:indices?indices.slice(1).map(i=>Number(ns[i]-ns[indices[0]])/Number(den)):[0,0,0]}))};
}
if(!isMainThread)parentPort.postMessage(run(workerData.bin,workerData.w));
else{
  const chunks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((res,rej)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{bin:process.argv[2],w}});
    worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=chunks.flatMap(c=>c.rows).sort((a,b)=>a.seed-b.seed);
  assert(rows.length===cfg.games&&rows.every((r,i)=>r.seed===cfg.prefix+i));
  const stats=Object.fromEntries(['opening','midgame','both'].map((m,j)=>{
    const gaps=rows.map(r=>r.gaps[j]),affected=rows.filter(r=>r.switches[j].length);
    return [m,{...summarize(gaps),won:gaps.filter(v=>v>0).length,lost:gaps.filter(v=>v<0).length,
      affected:affected.length,switches:affected.reduce((s,r)=>s+r.switches[j].length,0),
      least:affected.length?affected.reduce((a,b)=>b.gaps[j]<a.gaps[j]?b:a):null}];
  }));
  console.log(JSON.stringify({cfg,stats,eligible:[0,1].map(p=>rows.reduce((s,r)=>s+r.eligible[p],0)),endpoints:chunks.reduce((s,c)=>s+c.ends,0),affected:rows.filter(r=>r.switches.some(s=>s.length))}));
}
