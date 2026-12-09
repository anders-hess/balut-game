import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { reachFirstRoll, v1TerminalMass } from './eight-turn-expectation.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { summarize } from './paired-benchmark.mjs';
import { actionId } from './rollout-screen.mjs';
import { makeTurnPolicy } from './turn-policy-from-stops.mjs';

const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const reference=file('eleven-turn-within-turn').rows;
const design={cap:500000,workers:8,timeoutMs:90000,arms:['one','two','agree','agreeScore']};
const D=7776n**32n;
const bp=n=>Number(n)/Number(D);

function total(p,first,guide,choose,stops){
  const observe=position=>{
    if(position.rollsRemaining===2)return first;
    const base=guide(position),next=choose(position,base);
    return next;
  };
  const mass=v1TerminalMass(p,observe);
  assert.equal(mass.first,actionId(first));
  return [...mass.leaves].reduce((q,[id,x])=>{
    const value=stops[id];assert.equal(typeof value,'bigint');
    return q+value*x.count;
  },0n);
}
function solve(binary,f,i){
  const {guide}=cachedV1Guide(512),p=reachFirstRoll(f.seed,guide,11,i%8===0);
  const first=guide(p);
  assert.equal(actionId(first),f.base.id);
  const q=nativeProbe(binary,p,design.cap,design.timeoutMs,{maxTurns:11,withStopValues:true});
  assert.equal(q.status,'SOLVED_INTEGER');
  assert.equal(q.denominator,D);
  assert.equal(String(q.actions[f.base.id]),f.base.optimalLater);
  const v1=total(p,first,guide,(_,base)=>base,q.stopValues);
  assert.equal(String(v1),f.base.v1Later);
  const gold=makeTurnPolicy(p.scorecard,q.stopValues);
  assert.equal(total(p,first,guide,(pos,base)=>gold(pos,base).action,q.stopValues),q.actions[f.base.id]);
  const modes=[];
  const prepMs=[];
  // Any legal observation on this same board produces the same stop table.
  const roll={...p,rollsRemaining:1};
  for(const d of [1,2]){
    const begin=performance.now();
    const out=evaluateFeasibleSchedule({...roll,adaptiveTurns:d,withStopValues:true});
    const plan=makeTurnPolicy(p.scorecard,out.stopValues);
    prepMs.push(performance.now()-begin);
    const check=plan(roll,guide(roll));
    assert.deepEqual(Object.fromEntries(check.values.map(x=>[x.id,x.q])),
      Object.fromEntries(out.actions.map(x=>[x.id,x.lower])));
    modes.push(plan);
  }
  const stateCache=new Map();
  function choice(pos,base,arm){
    const key=pos.rollsRemaining+':'+pos.currentDice.join('');
    if(!stateCache.has(key))stateCache.set(key,modes.map(fun=>fun(pos,base).action));
    const [a,b]=stateCache.get(key);
    if(arm==='one')return a;
    if(arm==='two')return b;
    if(actionId(a)!==actionId(b))return base;
    if(arm==='agreeScore'&&(a.type!=='SCORE_NOW'||base.type!=='SCORE_NOW'))return base;
    return a;
  }
  const choose=(arm)=>(pos,base)=>choice(pos,base,arm);
  const variants=Object.fromEntries(design.arms.map(arm=>{
    const value=total(p,first,guide,choose(arm),q.stopValues);
    assert(value<=q.actions[f.base.id]);
    return [arm,String(value)];
  }));
  return {seed:f.seed,prepMs,variants,scoredAtFirst:first.type==='SCORE_NOW'};
}

function summary(rows){
  assert.deepEqual(rows.map(x=>x.seed),reference.map(f=>f.seed));
  const stats=(xs)=>({...summarize(xs),better:xs.filter(x=>x>0).length,worse:xs.filter(x=>x<0).length,
    tied:xs.filter(x=>x===0).length});
  const valid=rows.map((r,i)=>{
    const f=reference[i],b=BigInt(f.base.v1Later),opt=BigInt(f.base.optimalLater),extra=opt-b;
    assert.equal(r.prepMs.length,2);
    const vals=Object.fromEntries(design.arms.map(k=>{
      const v=BigInt(r.variants[k]);assert(v<=opt);
      if(r.scoredAtFirst)assert.equal(v,b);
      return [k,v-b];
    }));
    return {vals,extra};
  });
  const latency=d=>{
    const times=rows.map(r=>r.prepMs[d]).sort((a,b)=>a-b);
    return {median:times[Math.ceil(times.length/2)-1],p95:times[Math.ceil(.95*times.length)-1]};
  };
  return {positions:rows.length,scoredAtFirst:rows.filter(r=>r.scoredAtFirst).length,
    attainable:stats(valid.map(r=>bp(r.extra))),prepMs:[latency(0),latency(1)],
    comparisons:Object.fromEntries(design.arms.map(k=>[k,stats(valid.map(r=>bp(r.vals[k])))]))};
}
if(!isMainThread){
  const [binary,worker]=workerData;
  parentPort.postMessage(reference.flatMap((f,i)=>i%design.workers===worker?[solve(binary,f,i)]:[]));
}else if(process.argv[2]==='--frozen'){
  const f=file('eleven-turn-later-proxy');assert.deepEqual(f.design,design);
  assert.deepEqual(f.summary,summary(f.rows));console.log('PASS: frozen exact later-policy comparison');
}else{
  const args=process.argv.slice(2);assert.equal(args.length,1);
  const chunks=await Promise.all(Array.from({length:design.workers},(_,i)=>new Promise((res,rej)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:[args[0],i]});
    w.once('message',res);w.once('error',rej);w.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const keyed=new Map(chunks.flat().map(r=>[r.seed,r]));
  const rows=reference.map(f=>keyed.get(f.seed));
  console.log(JSON.stringify({design,summary:summary(rows)},null,2).slice(0,-2)+',\n  "rows": [\n'+
    rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
