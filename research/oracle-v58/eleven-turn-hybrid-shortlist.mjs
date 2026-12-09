import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calcTotals } from '../../src/logic/scoring.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { boundaryBatchValues } from './boundary-batch-values.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream, summarize } from './paired-benchmark.mjs';
import { reachFirstRoll } from './eight-turn-expectation.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { actionId, suffixBoundary } from './rollout-screen.mjs';

import { recommend } from '../../src/logic/oracle/index.js';
const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const calibration=new Map(file('eleven-turn-cheap-calibration').rows.map(r=>[r.seed,r]));
const reference=file('eleven-turn-preflight-wide').rows.filter(r=>r.best!==undefined);
const design={tail:4,paths:256,comparisonPaths:128,workers:8,cap:100000,truthCap:500000,
  rolloutSeed:812331000,stride:512,minGap:.1};
const D=7776n**BigInt(3*design.tail);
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
function processRoot(batch,cold,f,i){
  const prior=calibration.get(f.seed);
  const {guide}=cachedV1Guide(512),p=reachFirstRoll(f.seed,guide,11,i%8===0);
  const start=performance.now();
  const out=evaluateFeasibleSchedule({...p,adaptiveTurns:2});
  assert.equal(out.status,'FEASIBLE_LOWER');
  const v1=actionId(recommend(p).actions[0]);
  const base=out.actions.find(a=>a.id===v1);
  assert(base);
  const top=out.actions[0];
  const cohort=prior?'calibration':'other solved';
  if(prior)assert.equal(v1,prior.v1);
  if(top.lower===base.lower)return {seed:f.seed,cohort,v1,challenger:null,elapsedMs:performance.now()-start};
  const boards=new Map();
  const pairs=[];
  for(let j=0;j<design.paths;j++){
    const stream=fairRollStream(design.rolloutSeed+i*design.stride+j);
    pairs.push([base,top].map(action=>{
      const card=suffixBoundary(p,action,stream,design.tail,guide);
      const fingerprint=key(card);
      if(!boards.has(fingerprint))boards.set(fingerprint,{card,i:boards.size});
      return boards.get(fingerprint).i;
    }));
  }
  const cards=[...boards.values()].map(x=>x.card);
  const q=boundaryBatchValues(batch,cards,design.tail,{mode:'shared',cap:design.cap});
  assert.equal(q.denominator,D);
  const gaps=pairs.map(([a,b])=>Number(q.numerators[b]-q.numerators[a])/Number(D));
  const elapsedMs=performance.now()-start;
  const checks=[...new Set([pairs[0][0],pairs.at(-1)[1]])];
  for(const j of checks){
    const r=nativeProbe(cold,{scorecard:cards[j],currentDice:[1,2,3,4,5],rollsRemaining:2,turnsRemaining:design.tail},
      design.cap,12000,{beforeRoll:true});
    assert.equal(r.status,'SOLVED_INTEGER');
    assert.equal(r.turnStart.denominator,D);
    assert.equal(r.turnStart.numerator,q.numerators[j]);
  }
  const truth=nativeProbe(cold,p,design.truthCap,90000,{maxTurns:11});
  assert.equal(truth.status,'SOLVED_INTEGER');
  assert.equal(truth.states,f.pre.states);
  assert.equal(String(truth.actions[v1]),f.v1First);
  const topExact=Object.values(truth.actions).reduce((a,b)=>a>b?a:b);
  assert.equal(String(topExact),f.best);
  const exactGap=Number(truth.actions[top.id]-truth.actions[v1])/Number(truth.denominator);
  if(prior)assert(Math.abs(exactGap-(prior.regrets[v1]-prior.regrets[top.id]))<1e-14);
  return {seed:f.seed,cohort,v1,challenger:top.id,exactGap,distinct:cards.length,coldChecks:checks.length,
    elapsedMs,gaps};
}
function summary(rows){
  assert.deepEqual(rows.map(r=>r.seed),reference.map(f=>f.seed));
  const candidates=rows.filter(r=>r.challenger);
  for(const c of candidates){
    assert.equal(c.gaps.length,design.paths);
    assert(c.gaps.every(Number.isFinite));
  }
  function evaluate(rows,n){
    const tested=rows.filter(r=>r.challenger);
    const estimates=tested.map(r=>({r,s:summarize(r.gaps.slice(0,n))}));
    const accepted=estimates.filter(({s})=>s.mean>=design.minGap&&(s.approx95?.[0]??-Infinity)>0);
    const rewards=rows.map(r=>accepted.some(x=>x.r===r)?r.exactGap:0);
    return {positions:rows.length,nominations:tested.length,nominatedStrictBetter:tested.filter(r=>r.exactGap>0).length,
      nominatedStrictWorse:tested.filter(r=>r.exactGap<0).length,
      meanAbsGapError:estimates.length?estimates.reduce((s,{r,s:e})=>s+Math.abs(r.exactGap-e.mean),0)/estimates.length:null,
      accepted:accepted.map(({r,s})=>({seed:r.seed,estimatedGap:s.mean,nominal95:s.approx95,exactGap:r.exactGap})),
      better:rewards.filter(x=>x>0).length,worse:rewards.filter(x=>x<0).length,versusV1:summarize(rewards)};
  }
  const sorted=candidates.map(r=>r.elapsedMs).sort((a,b)=>a-b);
  return {medianNominationMs:sorted[Math.ceil(sorted.length/2)-1],coldChecks:candidates.reduce((n,r)=>n+r.coldChecks,0),
    distinctBoundaries:candidates.reduce((n,r)=>n+r.distinct,0),main:evaluate(rows,design.paths),
    calibration:evaluate(rows.filter(r=>r.cohort==='calibration'),design.paths),
    otherSolved:evaluate(rows.filter(r=>r.cohort==='other solved'),design.paths),
    comparison:evaluate(rows,design.comparisonPaths)};
}
if(!isMainThread){
  const [batch,cold,worker]=workerData;
  parentPort.postMessage(reference.flatMap((f,i)=>i%design.workers===worker?[processRoot(batch,cold,f,i)]:[]));
}else if(process.argv[2]==='--frozen'){
  const f=file('eleven-turn-hybrid-shortlist');
  assert.deepEqual(f.design,design);
  assert.deepEqual(f.summary,summary(f.rows));
  console.log('PASS: frozen shortlist accounting and exact reference gaps');
}else{
  const args=process.argv.slice(2);
  assert.equal(args.length,2);
  const chunks=await Promise.all(Array.from({length:design.workers},(_,i)=>new Promise((res,rej)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:[...args,i]});
    w.once('message',res);w.once('error',rej);w.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const keyed=new Map(chunks.flat().map(r=>[r.seed,r]));
  const rows=reference.map(f=>keyed.get(f.seed));
  console.log(JSON.stringify({design,summary:summary(rows),rows},null,2));
}
