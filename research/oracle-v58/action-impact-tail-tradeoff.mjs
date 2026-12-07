import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { evaluate } from './action-bellman.mjs';
import { mathematicalReport } from './action-impact-report.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { suffixBoundary, suffixScore } from './rollout-screen.mjs';

const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const design={
  tailTurns:[0,4,7], budgets:[8,16,32], seed:294000000, stride:256, cap:100000, timeoutMs:12000,
  selection:'Lowest seed not in the exact-seven pilot from each available turn/roll stratum in the independently cross-checked standard fixtures',
  timing:'One worker per position, a fresh V1 guide per variant, rotating variant order by worker index, cumulative elapsed ms including process startup and all action rollouts. Timings are offline, not browser measurements.',
};
const referenceSources=[
  'twelve-turn-holdout-reference',
  'thirteen-turn-holdout-reference','thirteen-turn-holdout-retry-reference','thirteen-turn-budget-reference',
  'fourteen-turn-holdout-reference',
];
const asNumber=({numerator,denominator})=>Number(numerator)/Number(denominator);
const mean=a=>a.reduce((s,n)=>s+n,0)/a.length;
const median=a=>{const x=[...a].sort((a,b)=>a-b);return (x[(x.length-1)>>1]+x[x.length>>1])/2;};
function inputs(){
  const {fixtures}=file('action-impact-calibration');
  const excluded=new Set(file('action-impact-hybrid-calibration').fixtures.map(x=>x.seed));
  const refs=new Map(referenceSources.flatMap(name=>file(name).rows.map(r=>[r.seed,r.result])));
  const selected=new Set();
  return fixtures.flatMap(([seed,turns,rolls])=>{
    const key=turns+':'+rolls;
    if(excluded.has(seed)||selected.has(key))return [];
    selected.add(key);
    const label=({12:'twelve',13:'thirteen',14:'fourteen'})[turns]+'-turn-holdout';
    return [{seed,position:file(label).rows.find(r=>r.seed===seed).position,result:refs.get(seed)}];
  });
}
function estimated(binary,position,arms,streams,tail){
  const started=performance.now();
  const den=7776n**BigInt(3*tail);
  const {guide}=cachedV1Guide(), memo=new Map();
  const totals=arms.map(()=>0n), checkpoints={};
  function value(a,stream){
    if(!tail)return BigInt(suffixScore(position,a,stream,guide));
    const card=suffixBoundary(position,a,stream,tail,guide);
    const key=JSON.stringify(card);
    if(!memo.has(key)){
      const answer=nativeProbe(binary,{scorecard:card,currentDice:[1,2,3,4,5],rollsRemaining:2,turnsRemaining:tail},
        design.cap,design.timeoutMs,{beforeRoll:true});
      assert.equal(answer.status,'SOLVED_INTEGER');
      assert.equal(answer.turnStart.denominator,den);
      memo.set(key,answer.turnStart.numerator);
    }
    return memo.get(key);
  }
  for(const [i,stream] of streams.entries()){
    for(const [a,action] of arms.entries())totals[a]+=value(action,stream);
    const paths=i+1;
    if(!design.budgets.includes(paths))continue;
    const scores=arms.map((a,j)=>({id:a.id,sum:totals[j]}))
      .sort((a,b)=>a.sum===b.sum?a.id.localeCompare(b.id):a.sum>b.sum?-1:1);
    checkpoints[paths]={leader:scores[0].id,
      expectedBP:Object.fromEntries(scores.map(x=>[x.id,Number(x.sum)/Number(den*BigInt(paths))])),
      distinctSolves:memo.size,elapsedMs:performance.now()-started};
  }
  return checkpoints;
}
function audit(binary,{seed,position,result},i){
  const first=design.seed+i*design.stride;
  const streams=Array.from({length:design.budgets.at(-1)},(_,i)=>fairRollStream(first+i));
  const truth=mathematicalReport(position,result);
  const arms=evaluate({...position,lookahead:1}).actions;
  assert.deepEqual(arms.map(a=>a.id).sort(),truth.rows.map(a=>a.id).sort());
  const order=design.tailTurns.map((_,j)=>design.tailTurns[(j+i)%design.tailTurns.length]);
  return {seed,first,turns:position.turnsRemaining,rolls:position.rollsRemaining,
    order,exactBest:truth.certifiedBest,truth:Object.fromEntries(truth.rows.map(a=>[a.id,
      {bp:asNumber(a.finalBP[0]),regret:asNumber(a.gapToBestBP[0])}])),
    modes:Object.fromEntries(order.map(t=>[t,estimated(binary,position,arms,streams,t)]))};
}
function stats(roots,t,budget){
  const valueErrors=[], gapErrors=[], regrets=[], timings=[];
  let solves=0;
  for(const root of roots){
    const r=root.modes[t][budget];
    const ids=Object.keys(root.truth);
    assert.deepEqual(Object.keys(r.expectedBP).sort(),[...ids].sort());
    for(const [i,id] of ids.entries()){
      const err=r.expectedBP[id]-root.truth[id].bp;
      valueErrors.push(err);
      for(const other of ids.slice(i+1)){
        gapErrors.push(Math.abs(err-(r.expectedBP[other]-root.truth[other].bp)));
      }
    }
    regrets.push(root.truth[r.leader].regret);
    timings.push(r.elapsedMs);
    solves+=r.distinctSolves;
  }
  return {tailTurns:t,budget,exactLeaders:regrets.filter(x=>x===0).length,
    meanExactRegretBP:mean(regrets), meanEstimateMinusOptimalBP:mean(valueErrors),
    meanAbsoluteErrorBP:mean(valueErrors.map(Math.abs)), meanPairwiseGapErrorBP:mean(gapErrors),
    medianElapsedMs:median(timings), maxElapsedMs:Math.max(...timings), distinctSolves:solves};
}
if(isMainThread){
  const binary=process.argv[2]; assert(binary);
  const positions=inputs();
  assert.equal(positions.length,8);
  const rows=await Promise.all(positions.map((input,i)=>new Promise((resolve,reject)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:{binary,input,i}});
    w.once('message',resolve); w.once('error',reject);
    w.once('exit',code=>{if(code!==0)reject(new Error('worker exit '+code));});
  })));
  const actionCount=rows.reduce((s,r)=>s+Object.keys(r.truth).length,0);
  const summary=design.tailTurns.flatMap(t=>design.budgets.map(b=>stats(rows,t,b)));
  console.log(JSON.stringify({design,roots:rows.length,actionCount,summary,rows},null,2));
}else{
  const {binary,input,i}=workerData;
  const result=audit(binary,input,i);
  console.error('completed',result.seed);
  parentPort.postMessage(result);
}
