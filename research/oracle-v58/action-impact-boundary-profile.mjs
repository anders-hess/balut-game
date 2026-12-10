import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { BIG_POINT_RULES, CATEGORIES } from '../../src/logic/gameConstants.js';
import { calcTotals } from '../../src/logic/scoring.js';
import { evaluate } from './action-bellman.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { suffixBoundary } from './rollout-screen.mjs';

const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const design={tailTurns:[4,7],paths:16,cap:100000,timeoutMs:12000,
  fixtures:'First sixteen stream paths of each frozen depth-tradeoff fixture, with alternate mode order',
  timing:'Reported solver wall time excludes init and response serialization. The outside-solver residual includes JS validation, spawn, process init, result emission and any contention.'};
const maxima=[20,25,30,20,30,30,50];
const thresholdCats=['fours','fives','sixes','choice'];
const filledCats=['straight','fullHouse'];

// Exact incremental-value equivalence for the compact native root shape.
// Two boards with this key have identical future reward transitions. They
// can have different secured points; subtract that reward before caching.
export function boundarySignature(card){
  const k=CATEGORIES.map(c=>card[c].filter(x=>x===null).length);
  const maxAdd=k.reduce((s,n,i)=>s+n*maxima[i],0);
  const {categoryTotals,totalSmall}=calcTotals(card);
  const p=thresholdCats.map(c=>{
    const i=CATEGORIES.indexOf(c),threshold=BIG_POINT_RULES[c].threshold;
    const subtotal=categoryTotals[c];
    return subtotal>=threshold||subtotal+k[i]*maxima[i]<threshold?-1:subtotal;
  });
  const alive=filledCats.map(c=>Number(card[c].includes(null)&&!card[c].includes(0)));
  const phase=totalSmall<450?totalSmall:450+(totalSmall-450)%50;
  const next=phase<300?300:phase<350?350:phase<400?400:phase<450?450:500;
  const total=phase+maxAdd<next?-1:phase;
  const global=totalSmall<300?-2:totalSmall<350?-1:totalSmall<400?0:
    totalSmall<450?1:2+Math.floor((totalSmall-450)/50);
  let secured=global+2*card.balut.filter(x=>x>0).length;
  for(const c of thresholdCats)if(categoryTotals[c]>=BIG_POINT_RULES[c].threshold)secured+=BIG_POINT_RULES[c].points;
  for(const c of filledCats)if(card[c].every(x=>x>0))secured+=BIG_POINT_RULES[c].points;
  return {key:JSON.stringify([k,p,alive,total]), secured};
}
function profile(binary,position,arms,streams,tail){
  const started=performance.now();
  const den=7776n**BigInt(3*tail);
  const rawMemo=new Map(), shapeMemo=new Map();
  const {guide}=cachedV1Guide();
  let callsMs=0,solverMs=0,redundantMs=0,redundantSolverMs=0,offsetCollisions=0;
  for(const stream of streams)for(const action of arms){
    const card=suffixBoundary(position,action,stream,tail,guide);
    const raw=JSON.stringify(card);
    if(rawMemo.has(raw))continue;
    const {key,secured}=boundarySignature(card);
    const before=performance.now();
    const out=nativeProbe(binary,{scorecard:card,currentDice:[1,2,3,4,5],rollsRemaining:2,turnsRemaining:tail},
      design.cap,design.timeoutMs,{beforeRoll:true});
    const callMs=performance.now()-before;
    assert.equal(out.status,'SOLVED_INTEGER');
    assert.equal(out.turnStart.denominator,den);
    rawMemo.set(raw,out.turnStart.numerator);
    callsMs+=callMs; solverMs+=out.solverMs;
    const offset=BigInt(secured)*den;
    if(shapeMemo.has(key)){
      const sample=shapeMemo.get(key);
      assert.equal(out.turnStart.numerator,sample.increment+offset);
      if(secured!==sample.secured)offsetCollisions++;
      redundantMs+=callMs; redundantSolverMs+=out.solverMs;
    }else shapeMemo.set(key,{increment:out.turnStart.numerator-offset,secured});
  }
  return {tail,elapsedMs:performance.now()-started,callsMs,solverMs,
    rawBoards:rawMemo.size,shapedBoards:shapeMemo.size,offsetCollisions,redundantMs,redundantSolverMs};
}
const aggregate=(rows,tail)=>{
  const mode=rows.map(r=>r.modes.find(x=>x.tail===tail));
  const sum=k=>mode.reduce((s,r)=>s+r[k],0);
  const work=['elapsedMs','callsMs','solverMs','rawBoards','shapedBoards','offsetCollisions','redundantMs','redundantSolverMs'];
  const out=Object.fromEntries(work.map(k=>[k,sum(k)]));
  const {elapsedMs,callsMs,solverMs}=out;
  return {...out,solverFraction:solverMs/elapsedMs,outsideSolverCallsFraction:(callsMs-solverMs)/elapsedMs,
    outsideCallFraction:(elapsedMs-callsMs)/elapsedMs};
};
if(isMainThread&&process.argv[2]){
  const binary=process.argv[2];
  const sample=file('action-impact-tail-tradeoff').fixtures;
  const labels={12:'twelve',13:'thirteen',14:'fourteen'};
  const rows=await Promise.all(sample.map(([seed,rolloutSeed,turns],i)=>new Promise((resolve,reject)=>{
    const position=file(labels[turns]+'-turn-holdout').rows.find(x=>x.seed===seed).position;
    const w=new Worker(new URL(import.meta.url),{workerData:{binary,position,seed,rolloutSeed,i}});
    w.once('message',resolve); w.once('error',reject);
    w.once('exit',code=>{if(code!==0)reject(new Error('worker exit '+code));});
  })));
  console.log(JSON.stringify({design,summary:Object.fromEntries(design.tailTurns.map(t=>[t,aggregate(rows,t)])),rows},null,2));
}else if(!isMainThread){
  const {binary,position,seed,rolloutSeed,i}=workerData;
  const arms=evaluate({...position,lookahead:1}).actions;
  const streams=Array.from({length:design.paths},(_,j)=>fairRollStream(rolloutSeed+j));
  const order=i%2?[...design.tailTurns].reverse():design.tailTurns;
  const modes=order.map(t=>profile(binary,position,arms,streams,t));
  console.error('completed',seed);
  parentPort.postMessage({seed,rolloutSeed,arms:arms.length,modes});
}
