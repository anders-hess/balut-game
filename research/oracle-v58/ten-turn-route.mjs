import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calcTotals } from '../../src/logic/scoring.js';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { reachFirstRoll } from './eight-turn-expectation.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { actionId } from './rollout-screen.mjs';

const config={seedBase:812250200,boards:32,workers:8,preflightTimeoutMs:2000,
  steps:[{turns:10,cap:250000,timeout:16000},{turns:9,cap:150000,timeout:12000},{turns:8,cap:100000,timeout:12000}]};
function preflight(binary,p,cap){
  const c=p.scorecard,{totalSmall,categoryTotals}=calcTotals(c);
  const args=[
    ...CATEGORIES.map(k=>c[k].filter(v=>v===null).length),
    ...['fours','fives','sixes','choice'].map(k=>categoryTotals[k]),
    ...['straight','fullHouse','balut'].map(k=>c[k].filter(v=>v>0).length),
    totalSmall,...p.currentDice,p.rollsRemaining,cap
  ].map(String);
  const r=spawnSync(binary,args,{encoding:'utf8',timeout:config.preflightTimeoutMs});
  if(r.error?.code==='ETIMEDOUT')return {status:'PREFLIGHT_TIMEOUT'};
  if(r.error)throw r.error;
  assert.equal(r.status,0,r.stderr);
  const value=JSON.parse(r.stdout);
  assert(Number.isInteger(value.states)&&value.states>0);
  assert(value.status==='EXCEEDS_COUNT'?value.states===cap+1:value.status==='FITS_COUNT'&&value.states<=cap);
  return value;
}
const stringify=(x)=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v);
const digest=(q)=>createHash('sha256').update(stringify([q.denominator,q.actions,q.stopValues])).digest('hex');
function run({counter,solver,positions,guide,gated}){
  const steps=[];
  for(const {turns,cap,timeout} of config.steps){
    const p=positions[turns];
    const start=performance.now();
    const pre=gated&&turns===10?preflight(counter,p,cap):undefined;
    const q=pre?.status==='EXCEEDS_COUNT'?{status:'STATE_LIMIT'}:nativeProbe(solver,p,cap,timeout,{maxTurns:10,withStopValues:true});
    const v1=q.status==='SOLVED_INTEGER'?undefined:actionId(guide(p));
    const qhash=q.status==='SOLVED_INTEGER'?digest(q):undefined;
    const ms=performance.now()-start;
    steps.push({turns,ms,status:q.status,...(qhash?{qhash,states:q.states}:{v1}),...(pre?{pre}:{})});
    if(q.status==='SOLVED_INTEGER')break;
  }
  return steps;
}
function block(counter,solver,worker){
  const rows=[];
  for(let i=worker;i<config.boards;i+=config.workers){
    const seed=config.seedBase+i;
    const {guide:prefix}=cachedV1Guide();
    const positions=Object.fromEntries(config.steps.map(({turns})=>[turns,reachFirstRoll(seed,prefix,turns,i%16===0)]));
    const guides=[cachedV1Guide().guide,cachedV1Guide().guide];
    const runMode=gated=>run({counter,solver,positions,guide:guides[+gated],gated});
    let direct,gated;
    if(i%2){gated=runMode(true);direct=runMode(false);}
    else{direct=runMode(false);gated=runMode(true);}
    rows.push({seed,direct,gated});
  }
  return rows;
}
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const pct=(xs,p)=>[...xs].sort((a,b)=>a-b)[Math.ceil(xs.length*p)-1]??null;
const timing=xs=>({meanMs:xs.length?sum(xs)/xs.length:null,medianMs:pct(xs,.5),p95Ms:pct(xs,.95)});
function summarize(rows){
  assert.equal(rows.length,config.boards);
  for(const [i,row] of rows.entries()){
    assert.equal(row.seed,config.seedBase+i);
    assert.equal(row.gated.length,row.direct.length);
    for(const [j,d] of row.direct.entries()){
      const g=row.gated[j];
      assert([d.ms,g.ms].every(ms=>Number.isFinite(ms)&&ms>0));
      assert(['SOLVED_INTEGER','STATE_LIMIT'].includes(d.status),'timed-out comparison is not a state-cap verdict');
      assert.equal(d.turns,config.steps[j].turns);
      assert.equal(g.turns,d.turns);
      assert.equal(g.status,d.status);
      assert.equal(g.qhash,d.qhash);
      assert.equal(g.v1,d.v1);
      assert.equal(g.states,d.states);
      if(d.status==='SOLVED_INTEGER'){
        assert.match(d.qhash,/^[a-f0-9]{64}$/);
        assert.equal(j,row.direct.length-1);
      }
      if(j===0&&g.pre.status!=='PREFLIGHT_TIMEOUT'){
        assert.equal(g.pre.status,d.status==='STATE_LIMIT'?'EXCEEDS_COUNT':'FITS_COUNT');
        assert.equal(g.pre.states,d.status==='STATE_LIMIT'?config.steps[0].cap+1:d.states);
      }
    }
  }
  const rejected=rows.filter(r=>r.direct[0].status!=='SOLVED_INTEGER');
  const accepted=rows.filter(r=>r.direct[0].status==='SOLVED_INTEGER');
  const first=(xs,key)=>timing(xs.map(r=>r[key][0].ms));
  return {
    exactByTurn:Object.fromEntries([10,9,8].map(t=>[t,rows.filter(r=>r.direct.some(d=>d.turns===t&&d.status==='SOLVED_INTEGER')).length])),
    unresolved:rows.filter(r=>r.direct.every(d=>d.status!=='SOLVED_INTEGER')).length,
    matchingExactNumeratorDigests:rows.filter(r=>r.direct.some(d=>d.qhash)).length,
    preflightTimeouts:rows.filter(r=>r.gated[0].pre.status==='PREFLIGHT_TIMEOUT').length,
    directFirst: first(rows,'direct'),gatedFirst:first(rows,'gated'),
    directRejected:first(rejected,'direct'),gatedRejected:first(rejected,'gated'),
    directAccepted:first(accepted,'direct'),gatedAccepted:first(accepted,'gated'),
    directAcrossTurns:timing(rows.map(r=>sum(r.direct.map(d=>d.ms)))),
    gatedAcrossTurns:timing(rows.map(r=>sum(r.gated.map(d=>d.ms))))
  };
}
if(!isMainThread)parentPort.postMessage(block(...workerData));
else if(process.argv[2]==='--frozen'){
  const f=JSON.parse(readFileSync(new URL('./ten-turn-route-results.json',import.meta.url)));
  assert.deepEqual(f.config,config);
  assert.deepEqual(f.summary,summarize(f.rows));
  console.log('PASS: frozen route decisions, exact digests and accounting');
}else{
  const args=process.argv.slice(2);
  assert.equal(args.length,2);
  const chunks=await Promise.all(Array.from({length:config.workers},(_,i)=>new Promise((res,rej)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:[...args,i]});
    w.once('message',res);w.once('error',rej);w.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=chunks.flat().sort((a,b)=>a.seed-b.seed);
  console.log(JSON.stringify({config,summary:summarize(rows)},null,2).slice(0,-2)+',\n  "rows": [\n'+
    rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
