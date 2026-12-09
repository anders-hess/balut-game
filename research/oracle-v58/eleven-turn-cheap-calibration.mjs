import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { recommend } from '../../src/logic/oracle/index.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { reachFirstRoll } from './eight-turn-expectation.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { actionId } from './rollout-screen.mjs';
import { summarize } from './paired-benchmark.mjs';

const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const design={perTier:8,workers:8,cap:500000,timeout:45000,agreementGateMinGap:0};
const roots=()=>{
  const solved=file('eleven-turn-preflight-wide').rows.filter(r=>r.best!==undefined);
  return [solved.filter(r=>r.pre.states<=250000),solved.filter(r=>r.pre.states>250000)].flatMap(xs=>
    Array.from({length:design.perTier},(_,i)=>xs[Math.floor(i*xs.length/design.perTier)]));
};
const key=a=>a.startsWith('hold:')?'hold':a.endsWith(':0')?'scratch':'score';
const max=a=>a.reduce((p,x)=>p>x?p:x);
const mean=a=>a.reduce((p,x)=>p+x,0)/a.length;
const pct=(xs,p)=>[...xs].sort((a,b)=>a-b)[Math.ceil(xs.length*p)-1];
function block(binary,worker){
  const res=[],selected=roots();
  for(let i=worker;i<selected.length;i+=design.workers){
    const fixture=selected[i],seed=fixture.seed,{guide}=cachedV1Guide();
    const p=reachFirstRoll(seed,guide,11,i%8===0);
    const v1=actionId(recommend(p).actions[0]);
    const q=nativeProbe(binary,p,design.cap,design.timeout,{maxTurns:11});
    assert.equal(q.status,'SOLVED_INTEGER');
    assert.equal(q.states,fixture.pre.states);
    assert.equal(String(q.actions[v1]),fixture.v1First);
    const top=max(Object.values(q.actions));
    assert.equal(String(top),fixture.best);
    const asNumber=x=>Number(x)/Number(q.denominator);
    const truth=Object.fromEntries(Object.entries(q.actions).map(([id,v])=>[id,asNumber(v)]));
    const regrets=Object.fromEntries(Object.entries(q.actions).map(([id,v])=>[id,asNumber(top-v)]));
    const passes={};
    for(const depth of i%2?[2,1]:[1,2]){
      const start=performance.now();
      const f=evaluateFeasibleSchedule({...p,adaptiveTurns:depth});
      const ms=performance.now()-start;
      assert.equal(f.status,'FEASIBLE_LOWER');
      assert.equal(f.denominator,q.denominator);
      assert.deepEqual(f.actions.map(a=>a.id).sort(),Object.keys(truth).sort());
      for(const a of f.actions)assert(a.lower<=q.actions[a.id]);
      const best=f.actions[0].lower;
      const bestIds=f.actions.filter(a=>a.lower===best).map(a=>a.id);
      const leader=bestIds.includes(v1)?v1:bestIds[0];
      passes[depth]={leader,unique:bestIds.length===1,ms,values:Object.fromEntries(f.actions.map(a=>[a.id,asNumber(a.lower)]))};
    }
    const a=passes[1],b=passes[2];
    const gate=a.unique&&b.unique&&a.leader===b.leader&&a.values[a.leader]>a.values[v1]+design.agreementGateMinGap&&b.values[b.leader]>b.values[v1]+design.agreementGateMinGap;
    res.push({seed,states:q.states,v1,truth,regrets,modes:passes,gated:gate?a.leader:v1});
  }
  return res;
}
function summary(rows){
  assert.deepEqual(rows.map(r=>r.seed),roots().map(r=>r.seed));
  const picks=(root,mode)=>mode==='v1'?root.v1:mode==='gated'?root.gated:root.modes[mode].leader;
  return {
    actions:rows.reduce((n,r)=>n+Object.keys(r.truth).length,0),
    gates:rows.filter(r=>r.v1!==r.gated).length,
    selections:Object.fromEntries(['v1',1,2,'gated'].map(mode=>{
      const regrets=rows.map(r=>r.regrets[picks(r,mode)]);
      const improvements=rows.map((r,i)=>r.regrets[r.v1]-regrets[i]);
      return [mode,{exactTop:regrets.filter(x=>x===0).length,
        betterThanV1:improvements.filter(x=>x>0).length,worseThanV1:improvements.filter(x=>x<0).length,
        regret:summarize(regrets),versusV1:summarize(improvements)}];
    })),
    feasibility:[1,2].map(depth=>{
      const quality=rows.flatMap(r=>{
        const values=r.modes[depth].values;
        for(const [id,value] of Object.entries(values))assert(value<=r.truth[id]+1e-12);
        return Object.keys(r.truth).map(id=>({kind:key(id),bias:values[id]-r.truth[id],
          gapError:Math.abs((values[id]-values[r.v1])-(r.truth[id]-r.truth[r.v1]))}));
      });
      return {depth,medianMs:pct(rows.map(r=>r.modes[depth].ms),.5),p95Ms:pct(rows.map(r=>r.modes[depth].ms),.95),
        meanEstimateMinusExact:mean(quality.map(x=>x.bias)),meanGapErrorAgainstV1:mean(quality.map(x=>x.gapError)),
        strata:['hold','score','scratch'].map(kind=>{
          const a=quality.filter(x=>x.kind===kind);
          return {kind,actions:a.length,meanGapErrorAgainstV1:a.length?mean(a.map(x=>x.gapError)):null};
        })};
    })
  };
}
if(!isMainThread)parentPort.postMessage(block(...workerData));
else if(process.argv[2]==='--frozen'){
  const f=file('eleven-turn-cheap-calibration');
  assert.deepEqual(f.design,design);
  assert.deepEqual(f.summary,summary(f.rows));
  console.log('PASS: frozen cheap bound calibration');
}else{
  const [binary]=process.argv.slice(2);
  assert(binary);
  const x=await Promise.all(Array.from({length:design.workers},(_,i)=>new Promise((resolve,reject)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:[binary,i]});
    w.once('message',resolve);w.once('error',reject);w.once('exit',c=>{if(c)reject(Error('worker '+c));});
  })));
  const keyed=new Map(x.flat().map(r=>[r.seed,r]));
  const rows=roots().map(f=>keyed.get(f.seed));
  console.log(JSON.stringify({design,summary:summary(rows)},null,2).slice(0,-2)+',\n  "rows": [\n'+
    rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
