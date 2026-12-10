import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { evaluate } from './action-bellman.mjs';
import { reachFirstRoll, v1TerminalMass } from './eight-turn-expectation.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { summarize } from './paired-benchmark.mjs';
import { actionId } from './rollout-screen.mjs';
const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const reference=file('eleven-turn-preflight-wide').rows.filter(r=>r.best!==undefined);
const nominations=new Map(file('eleven-turn-hybrid-shortlist').rows.filter(r=>r.challenger).map(r=>[r.seed,r.challenger]));
const design={cap:500000,workers:8,timeoutMs:90000};
const D=7776n**32n;
const bp=n=>Number(n)/Number(D);

function solve(binary,f,i){
  const {guide}=cachedV1Guide(2048),p=reachFirstRoll(f.seed,guide,11,i%8===0);
  const a=evaluate({...p,lookahead:1}).actions, v1=actionId(guide(p));
  const q=nativeProbe(binary,p,design.cap,design.timeoutMs,{maxTurns:11,withStopValues:true});
  assert.equal(q.status,'SOLVED_INTEGER');
  assert.equal(q.states,f.pre.states);
  assert.equal(q.denominator,D);
  assert.equal(String(q.actions[v1]),f.v1First);
  assert.deepEqual(a.map(x=>x.id).sort(),Object.keys(q.actions).sort());
  const ordered=[...a].sort((a,b)=>(a.id===v1?-1:b.id===v1?1:a.id.localeCompare(b.id)));
  const begin=performance.now();
  const values=ordered.map(action=>{
    // Force only this action; preserve the real V1 tie-breaking/order on later
    // rolls of this turn. Then use the SAME optimal ten-turn continuation.
    const ev=v1TerminalMass(p,x=>x.rollsRemaining===2?action:guide(x));
    assert.equal(ev.first,action.id);
    let value=0n;
    for(const [id,x] of ev.leaves){
      assert.equal(typeof q.stopValues[id],'bigint');
      value+=q.stopValues[id]*x.count;
    }
    const exact=q.actions[action.id];
    assert(exact>=value);
    if(action.id.startsWith('score:'))assert.equal(value,exact);
    return {id:action.id,value,exact};
  });
  const ms=performance.now()-begin;
  const [base]=values;
  const bestBy=k=>values.reduce((best,a)=>a[k]>best[k]?a:best);
  const fixed=bestBy('value'),opt=bestBy('exact');
  assert.equal(String(base.value),f.baseline);
  assert.equal(String(opt.exact),f.best);
  const pack=a=>({id:a.id,v1Later:String(a.value),optimalLater:String(a.exact)});
  return {seed:f.seed,actions:values.length,
    strictAfterFirst:values.filter(a=>a.exact>a.value).length,
    scratchActions:values.filter(a=>a.id.startsWith('score:')&&a.id.endsWith(':0')).length,
    ms,base:pack(base),fixed:pack(fixed),opt:pack(opt),
    nominated:nominations.has(f.seed)?pack(values.find(a=>a.id===nominations.get(f.seed))):null};
}

function summary(rows){
  assert.deepEqual(rows.map(x=>x.seed),reference.map(f=>f.seed));
  const a=rows.map((r,i)=>{
    const f=reference[i],b=r.base;
    assert.equal(b.optimalLater,f.v1First);
    assert.equal(b.v1Later,f.baseline);
    assert.equal(r.opt.optimalLater,f.best);
    assert.equal(r.nominated?.id,nominations.get(r.seed));
    const delta=(x,y,k)=>BigInt(x[k])-BigInt(y[k]);
    assert(delta(r.fixed,b,'v1Later')>=0n);
    assert(delta(r.opt,r.fixed,'optimalLater')>=0n);
    if(r.fixed.id!==b.id)assert(delta(r.fixed,b,'v1Later')>0n);
    const afterFirst=x=>BigInt(x.optimalLater)-BigInt(x.v1Later);
    for(const v of [b,r.fixed,r.opt,r.nominated].filter(Boolean)){
      assert(afterFirst(v)>=0n);
      if(v.id.startsWith('score:'))assert.equal(afterFirst(v),0n);
    }
    return {fixed:delta(r.fixed,b,'v1Later'),fixedRevalued:delta(r.fixed,b,'optimalLater'),
      v1LaterEdit:afterFirst(b),optLaterEdit:afterFirst(r.opt),
      pureFirst:delta(r.opt,b,'optimalLater'),
      missedFirst:delta(r.opt,r.fixed,'optimalLater'),
      exactOrderReversal:r.nominated&&delta(r.nominated,b,'v1Later')*delta(r.nominated,b,'optimalLater')<0n,
      name:r.nominated?.id,
      ...(r.nominated?{direct:bp(delta(r.nominated,b,'v1Later')),optimal:bp(delta(r.nominated,b,'optimalLater'))}:{})};
  });
  const metric=k=>summarize(a.map(r=>bp(r[k])));
  const timings=rows.map(x=>x.ms).sort((a,b)=>a-b);
  return {positions:rows.length,legalActions:rows.reduce((n,r)=>n+r.actions,0),
    scratchActions:rows.reduce((n,r)=>n+r.scratchActions,0),
    strictlyImprovedAfterFirst:rows.reduce((n,r)=>n+r.strictAfterFirst,0),
    v1FirstSameWithOptimalLater:rows.filter(r=>r.base.optimalLater===r.opt.optimalLater).length,
    v1FirstLaterUpgradeCount:a.filter(r=>r.v1LaterEdit>0n).length,
    fixedWinnerSwitches:a.filter(r=>r.fixed>0n).length,
    fixedWinnerExactBetter:a.filter(r=>r.fixedRevalued>0n).length,
    fixedWinnerExactWorse:a.filter(r=>r.fixedRevalued<0n).length,
    fixedWinnerExactBest:a.filter(r=>r.missedFirst===0n).length,
    nominationsChangingSign:a.filter(r=>r.exactOrderReversal).length,
    nominations:a.flatMap((r,i)=>r.name?[{seed:rows[i].seed,action:r.name,withV1Later:r.direct,withOptimalLater:r.optimal}]:[]),
    bestOfV1LaterVsV1:metric('fixed'),bestOfV1LaterRevaluedVsV1:metric('fixedRevalued'),
    optimumAfterUnchangedV1First:metric('v1LaterEdit'),optimumAfterOptimalFirst:metric('optLaterEdit'),
    bestFirstWithOptimalLater:metric('pureFirst'),gainOmittedByFixedLaterRanking:metric('missedFirst'),
    enumerationMedianMs:timings[Math.ceil(timings.length/2)-1],
    enumerationP95Ms:timings[Math.ceil(.95*timings.length)-1]};
}
if(!isMainThread){
  const [binary,worker]=workerData;
  parentPort.postMessage(reference.flatMap((f,i)=>i%design.workers===worker?[solve(binary,f,i)]:[]));
}else if(process.argv[2]==='--frozen'){
  const f=file('eleven-turn-within-turn');
  assert.deepEqual(f.design,design);
  assert.deepEqual(f.summary,summary(f.rows));
  console.log('PASS: frozen integer action ranking and within-turn accounting');
}else{
  const args=process.argv.slice(2);
  assert.equal(args.length,1);
  const chunks=await Promise.all(Array.from({length:design.workers},(_,i)=>new Promise((res,rej)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:[args[0],i]});
    w.once('message',res);w.once('error',rej);w.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const keyed=new Map(chunks.flat().map(r=>[r.seed,r]));
  const rows=reference.map(f=>keyed.get(f.seed));
  console.log(JSON.stringify({design,summary:summary(rows)},null,2).slice(0,-2)+',\n  "rows": [\n'+
    rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
