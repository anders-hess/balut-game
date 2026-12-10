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
const design={seedBase:812364000,boards:48,cap:500000,workers:8,timeoutMs:90000,minSixes:18,minChoiceBlanks:2};
const prior=file('eleven-turn-within-turn').rows;
assert(!prior.some(r=>r.seed>=design.seedBase&&r.seed<design.seedBase+design.boards));
const D=7776n**32n;
const bp=n=>Number(n)/Number(D);

function preserveSixes(pos,base,alternative){
  const small=base.smallPoints??base.score;
  return pos.rollsRemaining===0&&base.type==='SCORE_NOW'&&base.category==='sixes'&&small>=design.minSixes&&
    alternative.type==='SCORE_NOW'&&alternative.category==='choice'&&
    pos.scorecard.choice.filter(x=>x===null).length>=design.minChoiceBlanks;
}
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
function solve(binary,i){
  const seed=design.seedBase+i,{guide}=cachedV1Guide(512),p=reachFirstRoll(seed,guide,11,i%8===0);
  const first=guide(p),firstId=actionId(first);
  const t=performance.now();
  const q=nativeProbe(binary,p,design.cap,design.timeoutMs,{maxTurns:11,withStopValues:true});
  const solveMs=performance.now()-t;
  if(q.status==='STATE_LIMIT')return {seed,status:q.status,solveMs};
  assert.equal(q.status,'SOLVED_INTEGER');
  assert.equal(q.denominator,D);
  const v1=total(p,first,guide,(_,base)=>base,q.stopValues),opt=q.actions[firstId];
  const gold=makeTurnPolicy(p.scorecard,q.stopValues);
  assert.equal(total(p,first,guide,(pos,base)=>gold(pos,base).action,q.stopValues),opt);
  const plans=[1,2].map(adaptiveTurns=>makeTurnPolicy(p.scorecard,evaluateFeasibleSchedule({
    ...p,rollsRemaining:1,adaptiveTurns,withStopValues:true,
  }).stopValues));
  const cache=new Map(),blocked=new Set();
  function agreeScore(pos,base){
    const key=pos.rollsRemaining+':'+pos.currentDice.join('');
    if(!cache.has(key)){
      const [a,b]=plans.map(plan=>plan(pos,base).action);
      cache.set(key,a.type==='SCORE_NOW'&&base.type==='SCORE_NOW'&&actionId(a)===actionId(b)?a:base);
    }
    return cache.get(key);
  }
  const proxy=total(p,first,guide,agreeScore,q.stopValues);
  const guarded=total(p,first,guide,(pos,base)=>{
    const a=agreeScore(pos,base);
    if(!preserveSixes(pos,base,a))return a;
    blocked.add(pos.currentDice.join(''));
    return base;
  },q.stopValues);
  assert(proxy<=opt&&guarded<=opt&&v1<=opt);
  if(!blocked.size)assert.equal(guarded,proxy);
  if(first.type==='SCORE_NOW')assert(guarded===proxy&&proxy===v1&&v1===opt);
  return {seed,status:q.status,first:firstId,solveMs,states:q.states,blockedStates:blocked.size,
    v1:String(v1),opt:String(opt),proxy:String(proxy),guarded:String(guarded)};
}
function summary(rows){
  assert.deepEqual(rows.map(r=>r.seed),Array.from({length:design.boards},(_,i)=>design.seedBase+i));
  const solved=rows.filter(r=>r.status==='SOLVED_INTEGER');
  assert.equal(rows.filter(r=>r.status==='STATE_LIMIT').length+solved.length,rows.length);
  const stats=(xs)=>({...summarize(xs),better:xs.filter(x=>x>0).length,worse:xs.filter(x=>x<0).length,
    tied:xs.filter(x=>x===0).length});
  const valid=solved.map(r=>{
    const v1=BigInt(r.v1),opt=BigInt(r.opt),proxy=BigInt(r.proxy),guarded=BigInt(r.guarded);
    assert(opt>=proxy&&opt>=guarded&&opt>=v1);
    if(!r.blockedStates)assert.equal(guarded,proxy);
    return {seed:r.seed,blocked:r.blockedStates,delta:bp(guarded-proxy),
      proxy:bp(proxy-v1),guarded:bp(guarded-v1),ideal:bp(opt-v1)};
  });
  const eligible=valid.filter(r=>r.blocked);
  return {positions:rows.length,solved:solved.length,capped:rows.length-solved.length,
    triggers:eligible.map(({seed,blocked,delta})=>({seed,blocked,delta})),
    idealVsV1:stats(valid.map(r=>r.ideal)),proxyVsV1:stats(valid.map(r=>r.proxy)),
    guardedVsV1:stats(valid.map(r=>r.guarded)),guardVsProxy:stats(valid.map(r=>r.delta)),
    ...(eligible.length?{guardVsProxyWhenTriggered:stats(eligible.map(r=>r.delta))}:{})};
}
function checks(){
  const pos={rollsRemaining:0,scorecard:{choice:[25,null,null,29]}},base={type:'SCORE_NOW',category:'sixes',smallPoints:18};
  const choice={type:'SCORE_NOW',category:'choice',score:25};
  assert(preserveSixes(pos,base,choice));
  assert(!preserveSixes({...pos,rollsRemaining:1},base,choice));
  assert(!preserveSixes({...pos,scorecard:{choice:[25,21,null,29]}},base,choice));
  assert(!preserveSixes(pos,{...base,smallPoints:12},choice));
  assert(!preserveSixes(pos,{...base,category:'fullHouse'},choice));
}
if(!isMainThread){
  const [binary,worker]=workerData;
  parentPort.postMessage(Array.from({length:design.boards},(_,i)=>i).flatMap(i=>i%design.workers===worker?[solve(binary,i)]:[]));
}else if(process.argv[2]==='--frozen'){
  checks();
  const f=file('eleven-turn-choice-guard');assert.deepEqual(f.design,design);
  assert.deepEqual(f.summary,summary(f.rows));console.log('PASS: frozen exact holdout and guard boundaries');
}else{
  checks();
  const args=process.argv.slice(2);assert.equal(args.length,1);
  const chunks=await Promise.all(Array.from({length:design.workers},(_,i)=>new Promise((res,rej)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:[args[0],i]});
    w.once('message',res);w.once('error',rej);w.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=chunks.flat().sort((a,b)=>a.seed-b.seed);
  console.log(JSON.stringify({design,summary:summary(rows)},null,2).slice(0,-2)+',\n  "rows": [\n'+
    rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
