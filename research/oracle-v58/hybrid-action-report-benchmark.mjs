import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { renderDanish, mathematicalReport } from './action-impact-report.mjs';
import { boundaryBatchValues } from './boundary-batch-values.mjs';
import { hybridActionReport } from './hybrid-action-report.mjs';
import { nativeProbe } from './native-tail-probe.mjs';

const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const labels={12:'twelve',13:'thirteen',14:'fourteen'};
const refs=['twelve-turn-holdout-reference','thirteen-turn-holdout-reference',
  'thirteen-turn-holdout-retry-reference','thirteen-turn-budget-reference','fourteen-turn-holdout-reference'];
const design={tails:[4,7],samples:32,
  scope:'All 127 legal actions on eight frozen 12–14-turn fixtures; original seeds and paths',
  timing:'End to end: action generation, V1 replay, exact boundary integration, ranking and Danish table rendering. Not an app or device benchmark.'};
const value=f=>Number(f.numerator)/Number(f.denominator);
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const median=a=>{const x=[...a].sort((a,b)=>a-b);return (x[(x.length-1)>>1]+x[x.length>>1])/2;};
function singleLookup(binary,cards,tail){
  const denominator=7776n**BigInt(3*tail);
  const numerators=cards.map(scorecard=>{
    const a=nativeProbe(binary,{scorecard,currentDice:[1,2,3,4,5],rollsRemaining:2,turnsRemaining:tail},
      100000,12000,{beforeRoll:true});
    assert.equal(a.status,'SOLVED_INTEGER');
    assert.equal(a.turnStart.denominator,denominator);
    return a.turnStart.numerator;
  });
  return {denominator,numerators};
}
function audit({single,batch,seed,rolloutSeed,position,result,i}){
  const truth=mathematicalReport(position,result);
  const q=new Map(truth.rows.map(x=>[x.id,x]));
  const order=i%2?[...design.tails].reverse():design.tails;
  const modes=order.map(tail=>{
    const cold=(c,t)=>singleLookup(single,c,t);
    const shared=(c,t)=>boundaryBatchValues(batch,c,t);
    const processOrder=i%2?['shared','cold']:['cold','shared'];
    const r=Object.fromEntries(processOrder.map(k=>{
      const started=performance.now();
      const report=hybridActionReport(position,{tail,samples:design.samples,seed:rolloutSeed,
        lookup:k==='cold'?cold:shared});
      const output=renderDanish(report);
      return [k,{elapsedMs:performance.now()-started,report,output}];
    }));
    assert.deepEqual(r.cold.report,r.shared.report);
    assert.equal(r.cold.output,r.shared.output);
    const reported=r.shared.report.rows;
    assert.equal(reported.length,q.size);
    const errors=reported.map(x=>x.finalBP-value(q.get(x.id).finalBP[0]));
    const pairErrors=errors.flatMap((e,j)=>errors.slice(j+1).map(f=>Math.abs(e-f)));
    const lead=reported[0].id;
    return {tail,processOrder,actions:reported.length,leader:lead,optimal:truth.certifiedBest.includes(lead),
      regret:value(q.get(lead).gapToBestBP[0]),
      boundaryDigest:r.shared.report.boundaryDigest,boundaries:r.shared.report.boundaryValueCount,
      coldMs:r.cold.elapsedMs,sharedMs:r.shared.elapsedMs,
      absoluteErrorSum:errors.map(Math.abs).reduce((a,b)=>a+b,0),
      pairErrors:pairErrors.length,pairErrorSum:pairErrors.reduce((a,b)=>a+b,0)};
  });
  return {seed,rolloutSeed,modes};
}
if(isMainThread){
  const [single,batch]=process.argv.slice(2);
  assert(single&&batch);
  const baseline=file('action-impact-tail-tradeoff');
  const reference=new Map(refs.flatMap(n=>file(n).rows.map(r=>[r.seed,r.result])));
  const rows=await Promise.all(baseline.fixtures.map(([seed,rolloutSeed,turns],i)=>new Promise((resolve,reject)=>{
    const position=file(labels[turns]+'-turn-holdout').rows.find(x=>x.seed===seed).position;
    const w=new Worker(new URL(import.meta.url),{workerData:{single,batch,seed,rolloutSeed,position,result:reference.get(seed),i}});
    w.once('message',resolve); w.once('error',reject);
    w.once('exit',code=>{if(code!==0)reject(new Error('worker exit '+code));});
  })));
  const summary=Object.fromEntries(design.tails.map(t=>{
    const ms=rows.map(r=>r.modes.find(x=>x.tail===t));
    const sum=k=>ms.reduce((a,x)=>a+x[k],0);
    const g={actions:sum('actions'),boundaries:sum('boundaries'),optimalLeaders:ms.filter(x=>x.optimal).length,
      exactRegretBP:mean(ms.map(x=>x.regret)),absoluteErrorBP:sum('absoluteErrorSum')/sum('actions'),
      gapErrorBP:sum('pairErrorSum')/sum('pairErrors'),coldMedianMs:median(ms.map(x=>x.coldMs)),
      sharedMedianMs:median(ms.map(x=>x.sharedMs)),slowestSharedMs:Math.max(...ms.map(x=>x.sharedMs))};
    const old=baseline.summary.find(x=>x.tailTurns===t&&x.budget===design.samples);
    assert.equal(g.optimalLeaders,old.exactLeaders);
    assert.equal(g.boundaries,old.distinctSolves);
    assert(Math.abs(g.gapErrorBP-old.meanPairwiseGapErrorBP)<1e-12);
    return [t,g];
  }));
  console.log(JSON.stringify({design,summary,rows},null,2));
}else{
  const r=audit(workerData);
  console.error('completed',r.seed);
  parentPort.postMessage(r);
}
