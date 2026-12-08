import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { recommend } from '../../src/logic/oracle/index.js';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { reachFirstRoll, v1TerminalMass } from './eight-turn-expectation.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { extendedBoundaryBatchValues } from './boundary-batch-values.mjs';
import { actionId } from './rollout-screen.mjs';
import { summarize } from './paired-benchmark.mjs';

const D=7776n;
const design={seedBase:812181800,boards:48,workers:8,cap:250000,timeout:12000};
const holdout={seedBase:812191900,boards:96,workers:8,cap:150000,timeout:12000};
const ten={seedBase:812202000,boards:48,workers:8,cap:250000,timeout:16000,turns:10};
const peak=a=>a.reduce((x,y)=>x>y?x:y);
const percentile=(a,p)=>[...a].sort((x,y)=>x-y)[Math.ceil(p*a.length)-1];
function block(binary,batch,indices,config){
  const turns=config.turns??9;
  return indices.map(i=>{
    const seed=config.seedBase+i,{guide}=cachedV1Guide();
    const p=reachFirstRoll(seed,guide,turns,i%16===0);
    const started=performance.now();
    const q=nativeProbe(binary,p,config.cap,config.timeout,{maxTurns:10,withStopValues:true});
    const ms=performance.now()-started;
    if(q.status!=='SOLVED_INTEGER'){
      assert(['STATE_LIMIT','TIMEOUT'].includes(q.status));
      return {seed,ms,status:q.status};
    }
    const v1=v1TerminalMass(p,guide);
    assert.equal(v1.first,actionId(recommend(p).actions[0]));
    assert.equal(q.denominator,D**BigInt(3*(config.turns??9)-1));
    let observed=0n;
    for(const [id,x] of v1.leaves){assert.equal(typeof q.stopValues[id],'bigint');observed+=q.stopValues[id]*x.count;}
    const v1First=q.actions[v1.first],optimal=peak(Object.values(q.actions));
    assert(optimal>=v1First&&v1First>=observed);
    let parity=0;
    if(i%12===0){
      const ids=[...v1.leaves.keys()].slice(0,4);
      const ref=extendedBoundaryBatchValues(batch,ids.map(k=>v1.leaves.get(k).card),turns-1,{cap:250000,mode:turns===10?'cold':'shared'});
      assert.equal(ref.denominator,D**BigInt(3*(turns-1)));
      assert.deepEqual(ref.numerators,ids.map(id=>q.stopValues[id]));
      parity=ids.length;
    }
    return {seed,status:q.status,ms,states:q.states,parity,terminalScores:v1.leaves.size,
      first:v1.first,baseline:String(observed),v1FirstThenOptimal:String(v1First),optimal:String(optimal)};
  });
}
function summary(rows,config,independent){
  assert.equal(rows.length,config.boards);
  rows.forEach((r,i)=>assert.equal(r.seed,config.seedBase+i));
  const ok=rows.filter(x=>x.status==='SOLVED_INTEGER'),den=D**BigInt(3*(config.turns??9)-1),d=a=>Number(a)/Number(den);
  assert(ok.length>0);
  const gains=ok.map(r=>d(BigInt(r.optimal)-BigInt(r.baseline)));
  const first=ok.map(r=>d(BigInt(r.optimal)-BigInt(r.v1FirstThenOptimal)));
  assert(gains.every((v,i)=>v>=first[i]&&first[i]>=0));
  const cappedPolicy=(states)=>rows.map(r=>r.status==='SOLVED_INTEGER'&&r.states<=states?
    d(BigInt(r.optimal)-BigInt(r.baseline)):0);
  const caps=[100000,150000,250000].filter(cap=>cap<=config.cap).map(cap=>({cap,covered:ok.filter(r=>r.states<=cap).length,
    [config.turns===10?'gainWithNineFallback':'gainWithEightFallback']:summarize(cappedPolicy(cap)).mean}));
  return {solved:ok.length,stateLimit:rows.filter(r=>r.status==='STATE_LIMIT').length,
    timeout:rows.filter(r=>r.status==='TIMEOUT').length,strict:gains.filter(v=>v>0).length,
    solvedGain:summarize(gains),first:summarize(first),later:summarize(gains.map((x,i)=>x-first[i])),
    parity:ok.reduce((s,r)=>s+r.parity,0),caps,
    medianMs:percentile(ok.map(r=>r.ms),.5),p95Ms:percentile(ok.map(r=>r.ms),.95),
    maxSolvedStates:Math.max(...ok.map(r=>r.states)),...(independent?{
    boundedPolicyGain:summarize(cappedPolicy(config.cap)),
    allRequestsMedianMs:percentile(rows.map(r=>r.ms),.5),
    allRequestsP95Ms:percentile(rows.map(r=>r.ms),.95),
    maxRequestMs:Math.max(...rows.map(r=>r.ms))
  }:{})};
}
if(!isMainThread)parentPort.postMessage(block(...workerData));
else{
  const argv=process.argv.slice(2);
  const tenth=argv[0]==='--ten';
  const independent=tenth||argv[0]==='--holdout';
  const config=tenth?ten:independent?holdout:design;
  const [binary,batch]=independent?argv.slice(1):argv;
  const base=tenth?'ten-turn-expectation':independent?'nine-turn-expectation-holdout':'nine-turn-expectation';
  if(binary==='--frozen'){
    const a=JSON.parse(readFileSync(new URL('./'+base+'-results.json',import.meta.url)));
    assert.deepEqual(a.design,config);assert.deepEqual(a.summary,summary(a.rows,config,independent));
    console.log('PASS: frozen exact comparisons and fallback accounting');
  }else{
    assert(binary&&batch);
    const count=config.boards/config.workers;
    const chunks=await Promise.all(Array.from({length:config.workers},(_,i)=>new Promise((resolve,reject)=>{
      const w=new Worker(new URL(import.meta.url),{workerData:[binary,batch,Array.from({length:count},(_,j)=>i*count+j),config]});
      w.once('message',resolve);w.once('error',reject);w.once('exit',c=>{if(c)reject(Error('worker '+c));});
    })));
    const rows=chunks.flat();
    console.log(JSON.stringify({design:config,summary:summary(rows,config,independent)},null,2).slice(0,-2)+',\n  "rows": [\n'+
      rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
  }
}
