import assert from 'node:assert/strict';
import { isMainThread,parentPort,Worker,workerData } from 'node:worker_threads';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { makeDeepSolver } from './deep-paired-benchmark.mjs';
import { accept,findRoot,pair,pilot } from './midgame-boundary-confirm.mjs';
import { fairRollStream,play,summarize } from './paired-benchmark.mjs';
import { actionId } from './rollout-screen.mjs';
import { screen } from './whole-board-score-gate.mjs';

const pilotDesign={seed:306000000,games:960,screenSeed:307000000,stride:512,paths:pilot.screenPaths,
  tailTurns:7,scoreMinBP:pilot.minimumBP,cap:100000,timeoutMs:12000,
  control:'V1 until exact final seven',
  test:'One frozen scoring-category switch in 12–16-turn window. Union accepts either V1-continuation or exact-four continuation criterion. V1-only uses just V1 criterion. All share the exact final seven after scoring and the same realized dice.',
  independence:'Selection uses separate paths from the realized games; no downstream validation paths used for selection.'};
const replicate=isMainThread?process.argv[4]==='--replication':workerData.replicate;
const design=replicate?{...pilotDesign,seed:308000000,games:2400,screenSeed:309000000}:pilotDesign;
const stats=xs=>({...summarize(xs),signs:[1,0,-1].map(s=>xs.filter(x=>Math.sign(x)===s).length)});
function fullPair(seed,root,b,solve){
  const stream=fairRollStream(seed);
  const old=play(stream,'v1').trace;
  const memo=new Map();
  function common(p){
    const key=JSON.stringify([p.scorecard,p.currentDice,p.rollsRemaining]);
    if(!memo.has(key)){
      const answer=solve(p);
      assert.equal(answer.status,'EXACT');
      memo.set(key,answer);
    }
    return memo.get(key);
  }
  const shortExactSolver=common;
  const base=play(stream,'exact-tail',old,design.tailTurns,common,undefined,undefined,{shortExactSolver});
  let chosen=0;
  const other=play(stream,'exact-tail',old,design.tailTurns,common,undefined,(position,action)=>{
    if(position.turnsRemaining!==root.position.turnsRemaining||position.rollsRemaining!==0)return null;
    assert.deepEqual(position,root.position);
    assert.equal(actionId(action),root.a.id);
    assert.equal(++chosen,1);
    return b.action;
  },{shortExactSolver});
  assert.equal(chosen,1);
  const ix=28-root.position.turnsRemaining;
  assert.deepEqual(base.trace.slice(0,ix),other.trace.slice(0,ix));
  assert.deepEqual(base.trace[ix].map(x=>x.dice),other.trace[ix].map(x=>x.dice));
  assert.equal(base.trace[ix].at(-1).id,root.a.id);
  assert.equal(other.trace[ix].at(-1).id,b.id);
  for(const g of [base,other]){
    const exact=Object.values(g.phases).reduce((s,x)=>s+x.exact,0);
    const count=g.trace.slice(-design.tailTurns).flat().length;
    assert.equal(exact,count);
  }
  return {baseBP:base.totalBig,switchedBP:other.totalBig,distinctExactDecisions:memo.size};
}
function game(batch,solve,guide,i){
  const seed=design.seed+i;
  const r=findRoot(seed,guide);
  if(!r)return {seed,eligible:false,selected:false};
  const proposed=screen(r);
  if(!proposed.selected)return {seed,eligible:true,selected:false};
  const b=r.options.find(x=>x.id===proposed.id);
  assert(b&&b.id!==r.a.id);
  const selection=pair(batch,r.position,[r.a.action,b.action],guide,design.paths,design.screenSeed+i*design.stride,4,true);
  const v1=accept(selection.v1),four=accept(selection.exact),union=v1||four;
  const result=union?fullPair(seed,r,b,solve):null;
  return {seed,eligible:true,selected:true,turns:r.position.turnsRemaining,baseline:r.a.id,challenger:b.id,
    initial:selection,v1,four,union,result};
}
if(isMainThread){
  const [batch,single]=process.argv.slice(2);
  assert(batch&&single&&design.seed+design.games<design.screenSeed);
  if(replicate)assert(pilotDesign.screenSeed+pilotDesign.games*pilotDesign.stride<design.seed);
  const n=8;
  const rows=(await Promise.all(Array.from({length:n},(_,i)=>new Promise((resolve,reject)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:{batch,single,i,n,replicate}});
    w.once('message',resolve); w.once('error',reject);
    w.once('exit',code=>{if(code!==0)reject(new Error('worker exit '+code));});
  })))).flat().sort((a,b)=>a.seed-b.seed);
  assert.equal(rows.length,design.games);
  assert(rows.every((r,i)=>r.seed===design.seed+i));
  const effect=r=>r.result?r.result.switchedBP-r.result.baseBP:0;
  const compare=k=>({switched:rows.filter(r=>r[k]).length,...stats(rows.map(r=>r[k]?effect(r):0))});
  const summary={eligible:rows.filter(r=>r.eligible).length,nominated:rows.filter(r=>r.selected).length,
    v1:compare('v1'),four:compare('four'),union:compare('union'),
    unionMinusV1:{additional:rows.filter(r=>r.union&&!r.v1).length,
      ...stats(rows.map(r=>r.union&&!r.v1?effect(r):0))},
    distinctExactDecisions:rows.reduce((s,r)=>s+(r.result?.distinctExactDecisions??0),0),
    distinctScreenValues:rows.reduce((s,r)=>s+(r.initial?.distinct??0),0)};
  console.log(JSON.stringify({design,summary,rows},null,2));
}else{
  const {batch,single,i,n}=workerData;
  const {guide}=cachedV1Guide();
  const solve=makeDeepSolver(single,design.cap,design.timeoutMs);
  const out=[];
  for(let j=i;j<design.games;j+=n){
    const r=game(batch,solve,guide,j);out.push(r);
    if(r.selected)console.error(r.seed,r.v1,r.four,r.result?r.result.switchedBP-r.result.baseBP:null);
    if((j-i)%160===0)console.error('coverage',i,j);
  }
  parentPort.postMessage(out);
}
