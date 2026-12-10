import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { evaluate, evaluateFeasibleSchedule, evaluateThreeAdaptiveStopTable } from './action-bellman.mjs';
import { reachFirstRoll, v1TerminalMass } from './eight-turn-expectation.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { summarize } from './paired-benchmark.mjs';
import { actionId } from './rollout-screen.mjs';
import { makeTurnPolicy } from './turn-policy-from-stops.mjs';

const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const prior=file('eleven-turn-choice-guard').rows.filter(r=>r.status==='SOLVED_INTEGER');
const design={cap:500000,workers:8,timeoutMs:90000};
const D=7776n**32n,W=7776n;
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
  const first=guide(p),firstId=actionId(first),obs={...p,rollsRemaining:1};
  assert.equal(firstId,f.first);
  const bounds=[1,2].map(adaptiveTurns=>evaluateFeasibleSchedule({...obs,adaptiveTurns,withStopValues:true}));
  const plans=bounds.map(x=>makeTurnPolicy(p.scorecard,x.stopValues));
  const stopTwo=bounds[1].stopValues;
  const cache=new Map(),pairs=new Map();
  function agreeScore(pos,base){
    const key=pos.rollsRemaining+':'+pos.currentDice.join('');
    if(!cache.has(key)){
      const [a,b]=plans.map(plan=>plan(pos,base).action);
      cache.set(key,a.type==='SCORE_NOW'&&base.type==='SCORE_NOW'&&actionId(a)===actionId(b)?a:base);
    }
    return cache.get(key);
  }
  function isPair(pos,base,a){
    return pos.rollsRemaining===0&&base.type==='SCORE_NOW'&&base.category==='sixes'&&a.category==='choice';
  }
  // Scout reachable decisions with the existing policy BEFORE using any true values.
  const discovered=v1TerminalMass(p,pos=>{
    if(pos.rollsRemaining===2)return first;
    const base=guide(pos),a=agreeScore(pos,base);
    if(isPair(pos,base,a)){
      const from=actionId(base),to=actionId(a);
      pairs.set(from+'|'+to,{from,to});
    }
    return a;
  });
  assert.equal(discovered.first,firstId);
  if(!pairs.size)return {seed:f.seed,pairs:[],ms:0,old:f.proxy,gate:f.proxy};
  const started=performance.now();
  const dep=evaluateThreeAdaptiveStopTable({scorecard:p.scorecard,scoreIds:[...pairs.values()].flatMap(x=>[x.from,x.to])});
  const ms=performance.now()-started;
  const q=nativeProbe(binary,p,design.cap,design.timeoutMs,{maxTurns:11,withStopValues:true});
  assert.equal(q.status,'SOLVED_INTEGER');assert.equal(q.states,f.states);assert.equal(q.denominator,D);
  assert.equal(dep.denominator*W*W,D);
  for(const [id,v] of Object.entries(dep.scores))assert(stopTwo[id]<=v&&v<=q.stopValues[id]);
  const old=[...discovered.leaves].reduce((s,[id,x])=>s+q.stopValues[id]*x.count,0n);
  assert.equal(String(old),f.proxy);
  const gate=total(p,first,guide,(pos,base)=>{
    const a=agreeScore(pos,base);
    if(isPair(pos,base,a)&&dep.scores[actionId(a)]<=dep.scores[actionId(base)])return base;
    return a;
  },q.stopValues);
  const values=[...pairs.values()].map(({from,to})=>{
    const gap=stops=>String(stops[to]-stops[from]);
    return {from,to,two:gap(stopTwo),three:gap(dep.scores),truth:gap(q.stopValues)};
  });
  return {seed:f.seed,pairs:values,states:dep.states,ms,old:String(old),gate:String(gate)};
}
function stats(xs){
  if(!xs.length)return null;
  return {...summarize(xs),better:xs.filter(x=>x>0).length,worse:xs.filter(x=>x<0).length,tied:xs.filter(x=>x===0).length};
}
function summary(rows){
  assert.deepEqual(rows.map(r=>r.seed),prior.map(r=>r.seed));
  const pairs=rows.flatMap(r=>r.pairs),eligible=rows.filter(r=>r.pairs.length);
  const diff=r=>bp(BigInt(r.gate)-BigInt(r.old));
  const compare=d=>{
    const errors=pairs.map(r=>{
      const a=BigInt(r[d]),truth=BigInt(r.truth);
      return {error:Math.abs(bp((a-truth)*W*W)),correct:a*truth>0n||a===truth};
    });
    return {meanGapError:errors.reduce((s,r)=>s+r.error,0)/errors.length,
      correctSign:errors.filter(r=>r.correct).length};
  };
  return {solved:rows.length,eligible:eligible.length,pairs:pairs.length,depthTwo:compare('two'),depthThree:compare('three'),
    vetoes:pairs.filter(r=>BigInt(r.three)<=0n).length,
    vetoedCorrectly:pairs.filter(r=>BigInt(r.three)<=0n&&BigInt(r.truth)<0n).length,
    vetoedPositive:pairs.filter(r=>BigInt(r.three)<=0n&&BigInt(r.truth)>0n).length,
    gateVsProxy:stats(rows.map(diff)),gateVsProxyWhenEligible:stats(eligible.map(diff)),
    largestPairError:Math.max(...pairs.map(r=>Math.abs(bp((BigInt(r.three)-BigInt(r.truth))*W*W)))),
    buildMedianMs:eligible.map(r=>r.ms).sort((a,b)=>a-b)[Math.ceil(eligible.length/2)-1]};
}
function checks(){
  const scorecard={fours:[20,20,20,20],fives:[25,25,25,25],sixes:[24,24,null,null],
    straight:[20,20,20,20],fullHouse:[17,17,17,17],choice:[25,25,25,null],balut:[0,0,0,0]};
  const p={scorecard,currentDice:[6,6,6,6,6],rollsRemaining:0,lookahead:3},exact=evaluate(p);
  assert.equal(exact.status,'EXACT');
  const three=evaluateThreeAdaptiveStopTable({scorecard,scoreIds:exact.actions.map(x=>x.id)});
  assert.equal(exact.denominator,three.denominator);
  assert.deepEqual(three.scores,Object.fromEntries(exact.actions.map(a=>[a.id,a.lower])));
}
if(!isMainThread){
  const [binary,worker]=workerData;
  parentPort.postMessage(prior.flatMap((f,i)=>i%design.workers===worker?[solve(binary,f,i)]:[]));
}else if(process.argv[2]==='--frozen'){
  checks();
  const f=file('eleven-turn-choice-opportunity');assert.deepEqual(f.design,design);
  assert.deepEqual(f.summary,summary(f.rows));console.log('PASS: terminal independent Bellman and frozen opportunity accounting');
}else{
  checks();
  const args=process.argv.slice(2);assert.equal(args.length,1);
  const chunks=await Promise.all(Array.from({length:design.workers},(_,i)=>new Promise((res,rej)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:[args[0],i]});
    w.once('message',res);w.once('error',rej);w.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const keyed=new Map(chunks.flat().map(r=>[r.seed,r]));
  const rows=prior.map(f=>keyed.get(f.seed));
  console.log(JSON.stringify({design,summary:summary(rows)},null,2).slice(0,-2)+',\n  "rows": [\n'+
    rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
