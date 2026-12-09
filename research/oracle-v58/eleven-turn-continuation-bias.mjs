import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calcTotals } from '../../src/logic/scoring.js';
import { evaluate } from './action-bellman.mjs';
import { boundaryBatchValues, ExactBoundaryLimit, extendedBoundaryBatchValues } from './boundary-batch-values.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { reachFirstRoll } from './eight-turn-expectation.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { suffixBoundary } from './rollout-screen.mjs';

const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const prior=file('eleven-turn-hybrid-shortlist');
const design={seeds:[812300709,812300705,812300729],paths:4096,deepPaths:512,
  rolloutSeed:812355000,stride:8192,block:256,cap4:100000,cap7:250000};
const reference=design.seeds.map(seed=>prior.rows.find(r=>r.seed===seed));
function key(card){
  // Identical to the batch solver's public scorecard fields. Other
  // row order/history is irrelevant only AFTER V1 continuation stops.
  const {categoryTotals,totalSmall}=calcTotals(card);
  return [
    ...CATEGORIES.map(c=>card[c].filter(v=>v===null).length),
    ...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
    ...['straight','fullHouse','balut'].map(c=>card[c].filter(v=>v>0).length),
    totalSmall,
  ].join(',');
}
function blockMoments(xs){
  assert(xs.length&&xs.every(Number.isFinite));
  return {n:xs.length,sum:xs.reduce((s,x)=>s+x,0),ss:xs.reduce((s,x)=>s+x*x,0)};
}
function stats(ms){
  const n=ms.reduce((s,b)=>s+b.n,0),sum=ms.reduce((s,b)=>s+b.sum,0),ss=ms.reduce((s,b)=>s+b.ss,0);
  assert(n>=2);
  const mean=sum/n,se=Math.sqrt(Math.max(0,ss-sum*mean)/(n*(n-1)));
  return {n,mean,se,nominal95:[mean-1.96*se,mean+1.96*se]};
}
function build(batch,cold,f,i,tail){
  const start=performance.now(),{guide}=cachedV1Guide(512),p=reachFirstRoll(f.seed,guide,11,true);
  const legal=evaluate({...p,lookahead:1}).actions;
  const actions=[f.v1,f.challenger].map(id=>legal.find(x=>x.id===id));
  assert(actions.every(Boolean));
  const n=tail===4?design.paths:design.deepPaths,cap=tail===4?design.cap4:design.cap7;
  const boards=new Map();
  const pairs=Array.from({length:n},(_,j)=>{
    const stream=fairRollStream(design.rolloutSeed+i*design.stride+j);
    return actions.map(action=>{
      const card=suffixBoundary(p,action,stream,tail,guide),fingerprint=key(card);
      if(!boards.has(fingerprint))boards.set(fingerprint,{card,i:boards.size});
      return boards.get(fingerprint).i;
    });
  });
  const cards=[...boards.values()].map(x=>x.card);
  const den=7776n**BigInt(3*tail);
  const values=[];
  try{
    for(let j=0;j<cards.length;j+=2048){
      const solver=tail===4?boundaryBatchValues:extendedBoundaryBatchValues;
      const r=solver(batch,cards.slice(j,j+2048),tail,{cap,timeout:180000});
      assert.equal(r.denominator,den);
      values.push(...r.numerators);
    }
  }catch(e){
    if(!(e instanceof ExactBoundaryLimit))throw e;
    return {seed:f.seed,tail,limit:e.reason,capped:e.count,distinct:cards.length};
  }
  const elapsedMs=performance.now()-start;
  const checks=[...new Set([pairs[0][0],pairs.at(-1)[1]])];
  for(const j of checks){
    const r=nativeProbe(cold,{scorecard:cards[j],currentDice:[1,2,3,4,5],rollsRemaining:2,turnsRemaining:tail},
      cap,20000,{beforeRoll:true});
    assert.equal(r.status,'SOLVED_INTEGER');
    assert.equal(r.turnStart.denominator,den);
    assert.equal(r.turnStart.numerator,values[j]);
  }
  const gaps=pairs.map(([a,b])=>Number(values[b]-values[a])/Number(den));
  return {seed:f.seed,tail,distinct:cards.length,checks:checks.length,elapsedMs,gaps};
}
function strip(result){
  if(result.limit)return result;
  const {gaps,...s}=result,moments=[];
  for(let j=0;j<gaps.length;j+=design.block)moments.push(blockMoments(gaps.slice(j,j+design.block)));
  return {...s,moments};
}
function summarize(rows){
  assert.deepEqual(rows.map(x=>x.seed),design.seeds);
  return rows.map(({seed,shallow,deep,delta},i)=>{
    const f=reference[i],old=stats([blockMoments(f.gaps)]),four=stats(shallow.moments);
    assert.equal(shallow.seed,seed);
    assert.equal(deep.seed,seed);
    assert.equal(four.n,design.paths);
    const overlap=stats(shallow.moments.slice(0,design.deepPaths/design.block));
    assert.equal(overlap.n,design.deepPaths);
    const seven=deep.limit?null:stats(deep.moments);
    const shift=deep.limit?null:stats([delta]);
    if(seven){
      assert.equal(seven.n,design.deepPaths);
      assert.equal(shift.n,seven.n);
      assert(Math.abs(seven.mean-overlap.mean-shift.mean)<1e-12);
    }else assert.equal(delta,null);
    return {seed,challenges:f.challenger,exact:f.exactGap,old,four,overlap,seven,pairedSevenMinusFour:shift,
      fourMinusExact:four.mean-f.exactGap,checks:shallow.checks+(deep.checks??0),deepLimit:deep.limit??null};
  });
}
if(!isMainThread){
  const [batch,cold,i,tail]=workerData;
  parentPort.postMessage(build(batch,cold,reference[i],i,tail));
}else if(process.argv[2]==='--frozen'){
  const f=file('eleven-turn-continuation-bias');
  assert.deepEqual(f.design,design);
  assert.deepEqual(f.summary,summarize(f.rows));
  console.log('PASS: frozen continuation-depth and paired-shift accounting');
}else{
  const args=process.argv.slice(2);
  assert.equal(args.length,2);
  const results=await Promise.all(reference.flatMap((f,i)=>[4,7].map(tail=>new Promise((res,rej)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:[...args,i,tail]});
    w.once('message',res);w.once('error',rej);w.once('exit',c=>{if(c)rej(Error('worker '+c));});
  }))));
  const rows=reference.map((f,i)=>{
    const [a,b]=results.slice(i*2,i*2+2);
    assert.equal(a.tail,4);assert.equal(b.tail,7);
    return {seed:f.seed,shallow:strip(a),deep:strip(b),
      delta:b.limit?null:blockMoments(b.gaps.map((v,j)=>v-a.gaps[j]))};
  });
  console.log(JSON.stringify({design,summary:summarize(rows),rows},null,2));
}
