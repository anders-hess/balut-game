import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calcTotals } from '../../src/logic/scoring.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { reachFirstRoll, v1TerminalMass } from './eight-turn-expectation.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { elevenTurnSuccessorBatchValues } from './boundary-batch-values.mjs';
import { actionId } from './rollout-screen.mjs';
import { summarize } from './paired-benchmark.mjs';

const wide=isMainThread?process.argv[2]==='--wide':workerData[0];
const config=wide?
  {seedBase:812300700,boards:40,workers:8,cap:500000,profileCap:750000,timeout:45000}:
  {seedBase:812290600,boards:48,workers:8,cap:250000,profileCap:500000,timeout:25000};
const D=7776n, den=D**32n;
function count(binary,p,cap){
  const c=p.scorecard,{totalSmall,categoryTotals}=calcTotals(c);
  const args=[
    ...CATEGORIES.map(k=>c[k].filter(v=>v===null).length),
    ...['fours','fives','sixes','choice'].map(k=>categoryTotals[k]),
    ...['straight','fullHouse','balut'].map(k=>c[k].filter(v=>v>0).length),
    totalSmall,...p.currentDice,p.rollsRemaining,cap
  ].map(String);
  const start=performance.now();
  const r=spawnSync(binary,args,{encoding:'utf8',timeout:config.timeout});
  const ms=performance.now()-start;
  if(r.error)throw r.error;
  assert.equal(r.status,0,r.stderr);
  const v=JSON.parse(r.stdout);
  assert(v.status==='EXCEEDS_COUNT'?v.states===cap+1:v.status==='FITS_COUNT'&&v.states<=cap);
  return {...v,ms};
}
function block(counter,solver,deep,worker){
  const out=[];
  const {guide}=cachedV1Guide();
  for(let i=worker;i<config.boards;i+=config.workers){
    const seed=config.seedBase+i;
    const p=reachFirstRoll(seed,guide,11,i%16===0);
    const pre=count(counter,p,config.cap);
    if(pre.status==='EXCEEDS_COUNT'){
      const expanded=count(counter,p,config.profileCap);
      assert(expanded.states>config.cap);
      // A sampling audit, not a second slow exact probe on every rejection.
      if(i%12===0)assert.equal(nativeProbe(solver,p,config.cap,config.timeout,{maxTurns:11}).status,'STATE_LIMIT');
      out.push({seed,pre,expanded,capAudit:i%12===0});
      continue;
    }
    const start=performance.now();
    const q=nativeProbe(solver,p,config.cap,config.timeout,{maxTurns:11,withStopValues:true});
    const exactMs=performance.now()-start;
    assert.equal(q.status,'SOLVED_INTEGER');
    assert.equal(q.states,pre.states);
    assert.equal(q.denominator,den);
    const v1=v1TerminalMass(p,guide);
    assert.equal(v1.first,actionId(recommend(p).actions[0]));
    let baseline=0n;
    for(const [id,x] of v1.leaves){assert.equal(typeof q.stopValues[id],'bigint');baseline+=q.stopValues[id]*x.count;}
    const v1First=q.actions[v1.first],best=Object.values(q.actions).reduce((a,b)=>a>b?a:b);
    assert(best>=v1First&&v1First>=baseline);
    let parity=0;
    if(i%4===0){
      const ids=[...v1.leaves.keys()].slice(0,2);
      if(wide){
        for(const id of ids){
          const sub={scorecard:v1.leaves.get(id).card,currentDice:[1,2,3,4,5],rollsRemaining:2,turnsRemaining:10};
          const cold=nativeProbe(deep,sub,config.cap,config.timeout,{maxTurns:10,beforeRoll:true});
          assert.equal(cold.status,'SOLVED_INTEGER');
          assert.equal(cold.turnStart.denominator,D**30n);
          assert.equal(cold.turnStart.numerator,q.stopValues[id]);
        }
      }else{
        const ref=elevenTurnSuccessorBatchValues(deep,ids.map(id=>v1.leaves.get(id).card),{cap:config.cap});
        assert.equal(ref.denominator,D**30n);
        assert.deepEqual(ref.numerators,ids.map(id=>q.stopValues[id]));
      }
      parity=ids.length;
    }
    out.push({seed,pre,exactMs,parity,baseline:String(baseline),v1First:String(v1First),best:String(best)});
  }
  return out;
}
const frac=n=>Number(n)/Number(den);
const pct=(xs,p)=>[...xs].sort((a,b)=>a-b)[Math.ceil(xs.length*p)-1]??null;
function summary(rows){
  assert.equal(rows.length,config.boards);
  rows.forEach((r,i)=>{
    assert.equal(r.seed,config.seedBase+i);
    if(r.pre.status==='FITS_COUNT'){
      assert(Number.isFinite(r.exactMs)&&r.exactMs>0);
      assert(r.pre.states<=config.cap);
      assert(BigInt(r.best)>=BigInt(r.v1First)&&BigInt(r.v1First)>=BigInt(r.baseline));
    }else{
      assert.equal(r.pre.status,'EXCEEDS_COUNT');
      assert.equal(r.pre.states,config.cap+1);
      assert(r.expanded.states>config.cap);
      assert.equal(r.capAudit,i%12===0);
    }
  });
  const fit=rows.filter(r=>r.pre.status==='FITS_COUNT');
  const g=fit.map(r=>frac(BigInt(r.best)-BigInt(r.baseline)));
  const f=fit.map(r=>frac(BigInt(r.best)-BigInt(r.v1First)));
  return {
    exact:fit.length,rejected:rows.length-fit.length,
    countFits:[100000,150000,250000,500000,...(wide?[750000]:[])].map(cap=>({cap,fit:rows.filter(r=>(r.expanded??r.pre).states<=cap).length})),
    strict:g.filter(x=>x>0).length,capAudits:rows.filter(r=>r.capAudit).length,
    coldSuccessorChecks:fit.reduce((n,r)=>n+r.parity,0),
    gainOnSolved:summarize(g),firstChoiceOnSolved:summarize(f),
    mathematicalIncrementWithCommonExactTen:summarize(rows.map(r=>r.best===undefined?0:frac(BigInt(r.best)-BigInt(r.baseline)))),
    preMedianMs:pct(rows.map(r=>r.pre.ms),.5),preP95Ms:pct(rows.map(r=>r.pre.ms),.95),
    solvedMillisMedian:pct(fit.map(r=>r.exactMs),.5),
    ...(wide?{solvedP95Ms:pct(fit.map(r=>r.exactMs),.95),
      budgetTiers:[250000,500000].map((cap,i)=>{
        const rs=fit.filter(r=>r.pre.states<=cap&&(!i||r.pre.states>250000));
        return {
          cap,solved:rs.length,
          strict:rs.filter(r=>BigInt(r.best)>BigInt(r.baseline)).length,
          solvedMedianMs:pct(rs.map(r=>r.exactMs),.5),
          gainOnSolved:summarize(rs.map(r=>frac(BigInt(r.best)-BigInt(r.baseline))))
        };
      })
    }:{})
  };
}
if(!isMainThread)parentPort.postMessage(block(...workerData.slice(1)));
else if(process.argv[wide?3:2]==='--frozen'){
  const name=wide?'eleven-turn-preflight-wide':'eleven-turn-preflight';
  const f=JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
  assert.deepEqual(f.config,config);
  assert.deepEqual(f.summary,summary(f.rows));
  console.log('PASS: frozen eleven-turn cap and expectation accounting');
}else{
  const args=process.argv.slice(wide?3:2);
  assert.equal(args.length,3);
  const chunks=await Promise.all(Array.from({length:config.workers},(_,i)=>new Promise((res,rej)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:[wide,...args,i]});
    w.once('message',res);w.once('error',rej);w.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=chunks.flat().sort((a,b)=>a.seed-b.seed);
  console.log(JSON.stringify({config,summary:summary(rows)},null,2).slice(0,-2)+',\n  "rows": [\n'+
    rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
