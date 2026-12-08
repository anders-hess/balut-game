import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calcTotals } from '../../src/logic/scoring.js';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { reachFirstRoll } from './eight-turn-expectation.mjs';
import { nativeProbe } from './native-tail-probe.mjs';

const config={seedBase:812232300,boards:32,workers:8,cap:250000,timeout:16000};
function count(binary,p,cap){
  const {scorecard,currentDice,rollsRemaining}=p;
  const {totalSmall,categoryTotals}=calcTotals(scorecard);
  const args=[
    ...CATEGORIES.map(c=>scorecard[c].filter(v=>v===null).length),
    ...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
    ...['straight','fullHouse','balut'].map(c=>scorecard[c].filter(v=>v>0).length),
    totalSmall,...currentDice,rollsRemaining,cap
  ].map(String);
  const start=performance.now();
  const r=spawnSync(binary,args,{encoding:'utf8',timeout:config.timeout});
  const ms=performance.now()-start;
  if(r.error)throw r.error;
  assert.equal(r.status,0,r.stderr);
  return {...JSON.parse(r.stdout),ms};
}
function block(counter,solver,worker){
  const {guide}=cachedV1Guide();
  const rows=[];
  for(let i=worker;i<config.boards;i+=config.workers){
    const seed=config.seedBase+i;
    const p=reachFirstRoll(seed,guide,10,i%16===0);
    const pre=count(counter,p,config.cap);
    const start=performance.now();
    const q=nativeProbe(solver,p,config.cap,config.timeout,{maxTurns:10,withStopValues:true});
    const exact={status:q.status,ms:performance.now()-start,...(q.states===undefined?{}:{states:q.states})};
    let boundary;
    if(i%8===0&&q.status==='SOLVED_INTEGER'){
      boundary=[count(counter,p,q.states-1),count(counter,p,q.states)].map(({status,states})=>({status,states}));
    }
    rows.push({seed,pre,exact,...(boundary?{boundary}:{})});
  }
  return rows;
}
const quantile=(xs,q)=>[...xs].sort((a,b)=>a-b)[Math.ceil(xs.length*q)-1];
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
function summarize(rows){
  assert.equal(rows.length,config.boards);
  for(const [i,r] of rows.entries()){
    assert.equal(r.seed,config.seedBase+i);
    assert(r.pre.ms>0&&r.exact.ms>0);
    if(r.exact.status==='SOLVED_INTEGER'){
      assert.equal(r.pre.status,'FITS_COUNT');
      assert.equal(r.pre.states,r.exact.states);
      assert(r.exact.states<=config.cap);
      if(i%8===0)assert.deepEqual(r.boundary,[
        {status:'EXCEEDS_COUNT',states:r.exact.states},
        {status:'FITS_COUNT',states:r.exact.states}
      ]);
    }else{
      // This experiment intentionally fails on timeouts. Its certification
      // concerns only a deterministic state cap, not wall-clock availability.
      assert.equal(r.exact.status,'STATE_LIMIT');
      assert.equal(r.pre.status,'EXCEEDS_COUNT');
      assert.equal(r.pre.states,config.cap+1);
    }
  }
  const exact=rows.filter(r=>r.exact.status==='SOLVED_INTEGER');
  return {
    solved:exact.length,capped:rows.length-exact.length,
    boundaryChecks:exact.filter(r=>r.boundary).length,
    preflightMedianMs:quantile(rows.map(r=>r.pre.ms),.5),
    preflightP95Ms:quantile(rows.map(r=>r.pre.ms),.95),
    rejectedPreflightMedianMs:quantile(rows.filter(r=>r.exact.status==='STATE_LIMIT').map(r=>r.pre.ms),.5),
    probeOnlyMeanMs:mean(rows.map(r=>r.exact.ms)),
    preflightPlusAdmittedProbeMeanMs:mean(rows.map(r=>r.pre.ms+(r.pre.status==='FITS_COUNT'?r.exact.ms:0))),
    preflightPlusAdmittedP95Ms:quantile(exact.map(r=>r.pre.ms+r.exact.ms),.95)
  };
}
if(!isMainThread)parentPort.postMessage(block(...workerData));
else if(process.argv[2]==='--frozen'){
  const f=JSON.parse(readFileSync(new URL('./ten-turn-state-count-results.json',import.meta.url)));
  assert.deepEqual(f.config,config);
  assert.deepEqual(f.summary,summarize(f.rows));
  console.log('PASS: frozen state cap and exact count parity');
}else{
  const args=process.argv.slice(2);
  assert.equal(args.length,2);
  const parts=await Promise.all(Array.from({length:config.workers},(_,i)=>new Promise((resolve,reject)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:[...args,i]});
    w.once('message',resolve);w.once('error',reject);w.once('exit',c=>{if(c)reject(Error('worker '+c));});
  })));
  const rows=parts.flat().sort((a,b)=>a.seed-b.seed);
  console.log(JSON.stringify({config,summary:summarize(rows)},null,2).slice(0,-2)+',\n  "rows": [\n'+
    rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
