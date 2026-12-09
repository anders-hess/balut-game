import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { reachFirstRoll } from './eight-turn-expectation.mjs';
import { nativeProbe } from './native-tail-probe.mjs';

const config={seedBase:812381500,boards:24,workers:6,cap:250000,timeout:22000};
function block(ref,fast,checked,worker){
  const rows=[];
  const {guide}=cachedV1Guide();
  for(let i=worker;i<config.boards;i+=config.workers){
    const seed=config.seedBase+i;
    const turns=i%4<2?9:10;
    const p=reachFirstRoll(seed,guide,turns,i%12===0);
    function probe(b){const start=performance.now();const q=nativeProbe(b,p,config.cap,config.timeout,{maxTurns:10,withStopValues:true});return {q,ms:performance.now()-start};}
    const run=i%2?[probe(fast),probe(ref)].reverse():[probe(ref),probe(fast)];
    const [{q:a,ms:refMs},{q:b,ms:fastMs}]=run;
    assert.equal(a.status,b.status);
    assert(['SOLVED_INTEGER','STATE_LIMIT'].includes(a.status));
    const verify=(r)=>{
      assert.equal(r.status,a.status);
      if(a.status==='SOLVED_INTEGER'){
        for(const k of ['states','denominator','actions','stopValues'])assert.deepEqual(r[k],a[k]);
      }
    };
    verify(b);
    const audited=i%6===0;
    if(audited)verify(probe(checked).q);
    rows.push({seed,turns,status:a.status,...(a.status==='SOLVED_INTEGER'?{
      states:a.states,actions:Object.keys(a.actions).length,successors:Object.keys(a.stopValues).length,
    }:{}),audited,refMs,fastMs});
  }
  return rows;
}
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const p=(xs,q)=>[...xs].sort((a,b)=>a-b)[Math.ceil(xs.length*q)-1];
function summarize(rows){
  assert.equal(rows.length,config.boards);
  rows.forEach((r,i)=>{
    assert.equal(r.seed,config.seedBase+i);
    assert.equal(r.turns,i%4<2?9:10);
    assert(['SOLVED_INTEGER','STATE_LIMIT'].includes(r.status));
    assert.equal(r.audited,i%6===0);
    assert([r.refMs,r.fastMs].every(ms=>Number.isFinite(ms)&&ms>0));
  });
  const ok=rows.filter(r=>r.status==='SOLVED_INTEGER');
  return {
    solved:ok.length,capped:rows.length-ok.length,
    actionNumeratorChecks:sum(ok.map(r=>r.actions)),successorNumeratorChecks:sum(ok.map(r=>r.successors)),
    auditRoots:rows.filter(r=>r.audited).length,
    byTurn:[9,10].map(turns=>{
      const a=ok.filter(r=>r.turns===turns);
      return {turns,solved:a.length,medianPairedSpeedup:p(a.map(r=>r.refMs/r.fastMs),.5)};
    }),
    refSolvedMedianMs:p(ok.map(r=>r.refMs),.5),fastSolvedMedianMs:p(ok.map(r=>r.fastMs),.5),
    solvedMedianPairedSpeedup:p(ok.map(r=>r.refMs/r.fastMs),.5),
    refAllMeanMs:sum(rows.map(r=>r.refMs))/rows.length,fastAllMeanMs:sum(rows.map(r=>r.fastMs))/rows.length,
    refAllP95Ms:p(rows.map(r=>r.refMs),.95),fastAllP95Ms:p(rows.map(r=>r.fastMs),.95)
  };
}
if(!isMainThread)parentPort.postMessage(block(...workerData));
else if(process.argv[2]==='--frozen'){
  const f=JSON.parse(readFileSync(new URL('./nine-ten-flat-value-memo-results.json',import.meta.url)));
  assert.deepEqual(f.config,config);
  assert.deepEqual(f.summary,summarize(f.rows));
  console.log('PASS: frozen flat Bellman memo parity and accounting');
}else{
  const args=process.argv.slice(2);
  assert.equal(args.length,3);
  const chunks=await Promise.all(Array.from({length:config.workers},(_,i)=>new Promise((res,rej)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:[...args,i]});
    w.once('message',res);w.once('error',rej);w.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=chunks.flat().sort((a,b)=>a.seed-b.seed);
  console.log(JSON.stringify({config,summary:summarize(rows)},null,2).slice(0,-2)+',\n  "rows": [\n'+
    rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
