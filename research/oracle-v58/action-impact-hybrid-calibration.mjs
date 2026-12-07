import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { evaluate } from './action-bellman.mjs';
import { mathematicalReport } from './action-impact-report.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { fairRollStream, summarize } from './paired-benchmark.mjs';
import { suffixBoundary, suffixScore } from './rollout-screen.mjs';

const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const design={
  tailTurns:7, samples:32, seed:293000000, stride:256, cap:100000, timeoutMs:12000,
  selection:'Lowest seed in each of 3 roll stages at 12 and 13 turns, from cross-checked standard calibration fixtures',
};
const den=7776n**BigInt(3*design.tailTurns);
const asNumber=({numerator,denominator})=>Number(numerator)/Number(denominator);
const mean=a=>a.reduce((s,n)=>s+n,0)/a.length;
function inputs(){
  const {fixtures}=file('action-impact-calibration');
  return [12,13].flatMap(turns=>[0,1,2].map(rolls=>{
    const seed=fixtures.find(([,t,r])=>t===turns&&r===rolls)[0];
    const label=(turns===12?'twelve':'thirteen')+'-turn-holdout';
    const position=file(label).rows.find(r=>r.seed===seed).position;
    const result=file(label+'-reference').rows.find(r=>r.seed===seed).result;
    return {seed,position,result};
  }));
}

function audit(binary,{seed,position,result},i){
  const first=design.seed+i*design.stride;
  const streams=Array.from({length:design.samples},(_,i)=>fairRollStream(first+i));
  const truth=mathematicalReport(position,result);
  const reference=new Map(truth.rows.map(x=>[x.id,x]));
  const {guide}=cachedV1Guide();
  const memo=new Map();
  function exactBoundary(card){
    const key=JSON.stringify(card);
    if(!memo.has(key)){
      const answer=nativeProbe(binary,{scorecard:card,currentDice:[1,2,3,4,5],
        rollsRemaining:2,turnsRemaining:design.tailTurns},design.cap,design.timeoutMs,{beforeRoll:true});
      assert.equal(answer.status,'SOLVED_INTEGER');
      assert.equal(answer.turnStart.denominator,den);
      memo.set(key,answer.turnStart.numerator);
    }
    return memo.get(key);
  }
  const arms=evaluate({...position,lookahead:1}).actions;
  const rows=arms.map(a=>{
    const observed=[], exact=[];
    for(const [index,stream] of streams.entries()){
      const card=suffixBoundary(position,a,stream,design.tailTurns,guide);
      const boundary={scorecard:card,turnsRemaining:design.tailTurns,rollsRemaining:2,
        currentDice:stream[28-design.tailTurns][0]};
      const realized=suffixScore(boundary,guide(boundary),stream,guide);
      if(index===0||index===streams.length-1){
        let traced;
        assert.equal(suffixScore(position,a,stream,guide,p=>{
          if(p.turnsRemaining===design.tailTurns&&p.rollsRemaining===2)traced=p.scorecard;
        }),realized);
        assert.deepEqual(traced,card);
      }
      observed.push(BigInt(realized)*den);
      exact.push(exactBoundary(card));
    }
    return {id:a.id,exact:asNumber(reference.get(a.id).finalBP[0]),
      exactRegretBP:asNumber(reference.get(a.id).gapToBestBP[0]),observed,exactTail:exact};
  });
  const targets=['observed','exactTail'];
  const sampleDen=den*BigInt(design.samples);
  const leaders={};
  for(const key of targets){
    const scores=rows.map(r=>({id:r.id,sum:r[key].reduce((s,n)=>s+n,0n)}))
      .sort((a,b)=>a.sum===b.sum?a.id.localeCompare(b.id):a.sum>b.sum?-1:1);
    const leader=scores[0];
    leaders[key]=leader.id;
    for(const [j,{id,sum}] of scores.entries()){
      const a=rows.find(x=>x.id===id);
      const point=Number(sum)/Number(sampleDen);
      const uncertainty=summarize(a[key].map(v=>Number(v)/Number(den))).approx95;
      a[key+'Report']={rank:j+1,expectedBP:point,approx95:uncertainty};
    }
  }
  return {seed,first,turns:position.turnsRemaining,rolls:position.rollsRemaining,
    uniqueSolves:memo.size,leaders,exactBest:truth.certifiedBest,
    rows:rows.map(({observed,exactTail,...r})=>r)};
}
function stats(roots,key){
  const actions=roots.flatMap(x=>x.rows);
  const leaderRows=roots.map(r=>r.rows.find(x=>x.id===r.leaders[key]));
  const errs=actions.map(a=>a[key+'Report'].expectedBP-a.exact);
  const widths=actions.map(a=>a[key+'Report'].approx95?.reduce((a,b)=>b-a)??0);
  const pairErrors=[];
  for(const root of roots)for(let i=0;i<root.rows.length;i++)for(let j=i+1;j<root.rows.length;j++){
    const [a,b]=[root.rows[i],root.rows[j]];
    pairErrors.push(Math.abs((a[key+'Report'].expectedBP-b[key+'Report'].expectedBP)-(a.exact-b.exact)));
  }
  return {exactLeaders:leaderRows.filter(r=>r.exactRegretBP===0).length,
    meanExactRegretBP:mean(leaderRows.map(r=>r.exactRegretBP)),
    meanEstimateMinusOptimalBP:mean(errs),meanAbsoluteErrorBP:mean(errs.map(Math.abs)),
    meanPairwiseGapErrorBP:mean(pairErrors),
    meanNominalIntervalWidthBP:mean(widths)};
}
if(isMainThread){
  const binary=process.argv[2]; assert(binary);
  const rows=await Promise.all(inputs().map((input,i)=>new Promise((resolve,reject)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:{binary,input,i}});
    w.once('message',resolve); w.once('error',reject);
    w.once('exit',code=>{if(code!==0)reject(new Error('worker exit '+code));});
  })));
  const actionCount=rows.reduce((s,r)=>s+r.rows.length,0);
  console.log(JSON.stringify({design,summary:{
    roots:rows.length,actionCount,totalPaths:actionCount*design.samples,
    distinctSolves:rows.reduce((s,r)=>s+r.uniqueSolves,0),
    changedLeaders:rows.filter(r=>r.leaders.observed!==r.leaders.exactTail).length,
    observed:stats(rows,'observed'),exactTail:stats(rows,'exactTail'),
  },rows},null,2));
}else{
  const {binary,input,i}=workerData;
  const result=audit(binary,input,i);
  console.error('completed',result.seed,result.uniqueSolves);
  parentPort.postMessage(result);
}
