import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calcTotals, getTargetColumn } from '../../src/logic/scoring.js';
import { ExactBoundaryLimit, tenTurnScorePairValues } from './boundary-batch-values.mjs';
import { reachFirstRoll } from './eight-turn-expectation.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';

const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const reference=['eleven-turn-exact-score-pair','eleven-turn-exact-score-pair-adverse'].flatMap(n=>file(n).rows);
const design={cap:125000,workers:7,timeout:85000};
const D=7776n**30n;
function successor(card,id){
  const [,cat,s]=id.split(':'),score=Number(s),target=getTargetColumn(card,cat,score);
  assert(target>=0);
  const row=card[cat].slice();
  assert.equal(row[target],null);
  row[target]=score;
  return {...card,[cat]:row};
}
function count(counter,card){
  const {categoryTotals,totalSmall}=calcTotals(card);
  const args=[...CATEGORIES.map(c=>card[c].filter(x=>x===null).length),
    ...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
    ...['straight','fullHouse','balut'].map(c=>card[c].filter(x=>x>0).length),
    totalSmall,1,2,3,4,5,2,design.cap].map(String);
  const started=performance.now(),p=spawnSync(counter,args,{encoding:'utf8',timeout:design.timeout});
  const ms=performance.now()-started;
  assert.ifError(p.error);
  assert.equal(p.status,0,p.stderr);
  const r=JSON.parse(p.stdout);
  assert(r.status==='FITS_COUNT'?r.states<=design.cap:r.status==='EXCEEDS_COUNT'&&r.states===design.cap+1);
  return {...r,ms};
}
function solve(counter,binary,f,i){
  const {guide}=cachedV1Guide(),p=reachFirstRoll(f.seed,guide,11,i%8===0);
  const cards=[f.from,f.to].map(id=>successor(p.scorecard,id)),expected=[...f.cold.n];
  if(i%2){cards.reverse();expected.reverse();}
  const counts=cards.map(card=>count(counter,card)),capped=counts.filter(x=>x.status==='EXCEEDS_COUNT').length;
  const start=performance.now();
  let actualCapped=0;
  try{
    // Match per-successor count semantics: cold rather than sharing a prior memo.
    const r=tenTurnScorePairValues(binary,cards,{mode:'cold',cap:design.cap,timeout:design.timeout});
    assert.equal(r.denominator,D);
    assert.deepEqual(r.numerators.map(String),expected);
  }catch(e){
    if(!(e instanceof ExactBoundaryLimit)||e.reason!=='STATE_LIMIT')throw e;
    actualCapped=e.count;
  }
  const attemptMs=performance.now()-start;
  assert.equal(actualCapped,capped);
  return {seed:f.seed,from:f.from,to:f.to,counts,actualCapped,attemptMs};
}
function summary(rows){
  const pct=(xs,p)=>[...xs].sort((a,b)=>a-b)[Math.ceil(xs.length*p)-1]??null;
  const mean=xs=>xs.reduce((s,n)=>s+n,0)/xs.length;
  assert.equal(rows.length,reference.length);
  const comparisons=rows.map((r,i)=>{
    const f=reference[i];assert.deepEqual([r.seed,r.from,r.to],[f.seed,f.from,f.to]);
    assert.equal(r.counts.filter(c=>c.status==='EXCEEDS_COUNT').length,r.actualCapped);
    const check=r.counts[0].ms+(r.counts[0].status==='FITS_COUNT'?r.counts[1].ms:0);
    return {r,check,total:check+(r.actualCapped?0:r.attemptMs)};
  });
  const denied=comparisons.filter(x=>x.r.actualCapped),admitted=comparisons.filter(x=>!x.r.actualCapped);
  return {pairs:rows.length,denied:denied.length,admitted:admitted.length,
    cappedSuccessors:rows.reduce((s,r)=>s+r.actualCapped,0),
    firstCapShortCircuits:rows.filter(r=>r.counts[0].status==='EXCEEDS_COUNT').length,
    deniedMedianWithout: pct(denied.map(x=>x.r.attemptMs),.5),deniedMedianPreflight:pct(denied.map(x=>x.check),.5),
    admittedMedianAttempt:pct(admitted.map(x=>x.r.attemptMs),.5),
    admittedMedianPreflightOverhead:pct(admitted.map(x=>x.check),.5),
    actualMeanAttemptMs:mean(rows.map(r=>r.attemptMs)),
    projectedMeanWithPreflightMs:mean(comparisons.map(x=>x.total))};
}
if(!isMainThread){
  const [counter,binary,worker]=workerData;
  parentPort.postMessage(reference.flatMap((f,i)=>i%design.workers===worker?[{i,...solve(counter,binary,f,i)}]:[]));
}else if(process.argv[2]==='--frozen'){
  const f=file('eleven-turn-score-pair-preflight');assert.deepEqual(f.design,design);
  assert.deepEqual(f.summary,summary(f.rows));console.log('PASS: frozen exact successor admission and budget accounting');
}else{
  const args=process.argv.slice(2);assert.equal(args.length,2);
  const chunks=await Promise.all(Array.from({length:design.workers},(_,i)=>new Promise((res,rej)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:[...args,i]});
    w.once('message',res);w.once('error',rej);w.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=chunks.flat().sort((a,b)=>a.i-b.i).map(({i,...r})=>r);
  console.log(JSON.stringify({design,summary:summary(rows)},null,2).slice(0,-2)+',\n  "rows": [\n'+
    rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
