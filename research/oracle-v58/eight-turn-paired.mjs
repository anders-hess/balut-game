import assert from 'node:assert/strict';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
import { fairRollStream, play, summarize } from './paired-benchmark.mjs';
import { makeDeepSolver } from './deep-paired-benchmark.mjs';
import { makeWholeTurnPolicy } from './whole-turn-paired.mjs';
import { prepareExactWholeTurn } from './whole-turn-plan.mjs';

const design={seedBase:812081500,games:96,workers:8,cap:250000,timeoutMs:12000};
const ids=(g,n)=>g.trace.slice(0,n).map(t=>t.map(x=>x.id));

function block(binary,start,end){
  const commonRaw=makeDeepSolver(binary,design.cap,design.timeoutMs);
  const rows=[];
  for(let seed=start;seed<end;seed++){
    const cache=new Map();
    const common=p=>{
      const key=JSON.stringify(p);
      if(cache.has(key))return cache.get(key);
      const q=commonRaw(p);
      assert.equal(q.status,'EXACT','both arms require a common exact final seven');
      cache.set(key,q);
      return q;
    };
    let plan, ms;
    const startPlan=p=>{
      assert.equal(p.turnsRemaining,8);
      assert(!plan);
      const started=performance.now();
      plan=prepareExactWholeTurn(binary,p,design.cap,design.timeoutMs);
      ms=performance.now()-started;
      return plan;
    };
    const stream=fairRollStream(seed),v1=play(stream,'v1');
    const seven=play(stream,'exact-tail',v1.trace,7,common);
    const eight=play(stream,'exact-tail',v1.trace,8,makeWholeTurnPolicy(common,startPlan,true));
    assert.deepEqual(ids(seven,21),ids(v1,21));
    assert.deepEqual(ids(eight,20),ids(v1,20));
    const moves=[seven.trace[20],eight.trace[20]].map(t=>t.map(x=>x.id));
    const changed=JSON.stringify(moves[0])!==JSON.stringify(moves[1]);
    const exact=plan.status==='SOLVED_INTEGER';
    assert(exact||['TIMEOUT','STATE_LIMIT'].includes(plan.status));
    if(!changed)assert.deepEqual(ids(eight),ids(seven));
    if(!exact)assert(!changed,'a whole-turn cap must preserve the baseline');
    const later=Object.values(eight.planComparisons).reduce((s,x)=>s+x.decisions,0);
    assert.equal(later,exact?moves[1].length-1:0);
    const firstRegret=exact ? Number(Object.values(plan.actions).reduce((a,b)=>a>b?a:b)-
      plan.actions[moves[0][0]])/Number(plan.denominator):null;
    assert.equal(moves[0][0]!==moves[1][0],firstRegret>0);
    rows.push({seed,v1:v1.totalBig,seven:seven.totalBig,eight:eight.totalBig,moves,changed,
      route:plan.status,ms,later,firstRegret,...(exact?{states:plan.states,bytes:plan.serializedTableBytes}:{})});
  }
  return rows;
}

function aggregate(rows){
  assert.equal(rows.length,design.games);
  const diff=(a,b)=>{const d=rows.map(x=>x[a]-x[b]);return {
    ...summarize(d),wins:d.filter(x=>x>0).length,ties:d.filter(x=>!x).length,losses:d.filter(x=>x<0).length};};
  const ms=rows.map(x=>x.ms).sort((a,b)=>a-b);
  rows.forEach((x,i)=>{
    assert.equal(x.seed,design.seedBase+i);
    assert(x.changed||x.seven===x.eight);
  });
  return {solved:rows.filter(x=>x.route==='SOLVED_INTEGER').length,
    stateLimits:rows.filter(x=>x.route==='STATE_LIMIT').length,
    timeouts:rows.filter(x=>x.route==='TIMEOUT').length,
    changedTurns:rows.filter(x=>x.changed).length,changedFirst:rows.filter(x=>x.firstRegret>0).length,
    laterPlanned:rows.reduce((s,x)=>s+x.later,0),medianMs:(ms[47]+ms[48])/2,maxMs:ms.at(-1),
    eightVsSeven:diff('eight','seven'),eightVsV1:diff('eight','v1'),sevenVsV1:diff('seven','v1')};
}
if(!isMainThread){
  const rows=block(...workerData);
  console.error('completed',rows[0].seed,rows.length);
  parentPort.postMessage(rows);
}else{
  const [binary]=process.argv.slice(2);
  if(binary==='--frozen'){
    const a=JSON.parse(readFileSync(new URL('./eight-turn-paired-results.json',import.meta.url)));
    assert.deepEqual(a.design,design);assert.deepEqual(a.summary,aggregate(a.rows));
    console.log('PASS: frozen eight-turn comparison');
  }else{
    assert(binary);
    const batch=design.games/design.workers;
    const chunks=await Promise.all(Array.from({length:design.workers},(_,i)=>new Promise((resolve,reject)=>{
      const start=design.seedBase+i*batch;
      const w=new Worker(new URL(import.meta.url),{workerData:[binary,start,start+batch]});
      w.once('message',resolve);w.once('error',reject);w.once('exit',c=>{if(c)reject(Error('worker '+c));});
    })));
    const rows=chunks.flat();
    console.log(JSON.stringify({design,summary:aggregate(rows),rows},null,2));
  }
}
