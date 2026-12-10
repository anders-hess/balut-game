import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { DIST } from '../../src/logic/oracle/probabilities.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { reachFirstRoll } from './eight-turn-expectation.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { applyReroll } from './paired-benchmark.mjs';
import { actionId } from './rollout-screen.mjs';
import { makeTurnPolicy } from './turn-policy-from-stops.mjs';
const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const design={seedBase:812377500,boards:128,workers:8,budgets:[2,4,6]};
const W=7776;
const sum=xs=>xs.reduce((s,n)=>s+n,0);
const sorted=xs=>xs.slice().sort((a,b)=>a-b);
const assertMass=edges=>assert(edges.every(e=>Number.isSafeInteger(e.mass)&&e.mass>0));
function add(map,l,r,mass){
  const key=l+'|'+r;
  const row=map.get(key);
  if(row)row.mass+=mass;else map.set(key,{l,r,mass});
}
function captureWeight(edges,keys){
  return sum(edges.filter(e=>keys.has(e.l)&&keys.has(e.r)).map(e=>e.mass));
}
const ranked=xs=>[...xs].sort(([a,x],[b,y])=>y-x||a.localeCompare(b));
// Optimize the mass of fully covered pairs. For a fixed subset of Sixes
// successors, each additional independent Choice successor adds a known mass.
function select(edges,k){
  assertMass(edges);
  const left=[...new Set(edges.map(e=>e.l))].sort(),marg=new Map();
  assert(left.length<=6);
  for(const {l,r,mass} of edges)for(const id of [l,r])marg.set(id,(marg.get(id)??0)+mass);
  const marginal=captureWeight(edges,new Set(ranked(marg).slice(0,k).map(([id])=>id)));
  let optimal=0;
  for(let mask=1;mask<(1<<left.length);mask++){
    const L=new Set(left.filter((_,i)=>mask&(1<<i)));
    if(L.size>=k)continue;
    const weights=new Map();
    for(const {l,r,mass} of edges)if(L.has(l))weights.set(r,(weights.get(r)??0)+mass);
    const mass=sum(ranked(weights).slice(0,k-L.size).map(([,w])=>w));
    if(mass>optimal)optimal=mass;
  }
  assert(optimal>=marginal&&optimal<=sum(edges.map(e=>e.mass)));
  if(k===2)assert.equal(optimal,Math.max(0,...edges.map(e=>e.mass)));
  return {optimal,marginal};
}
function orderedFirst(root,hold){
  const out=new Map(),noise=Array(5);
  function visit(i){
    if(i===5){
      const dice=applyReroll(root,hold,noise),key=dice.join('');
      const entry=out.get(key);
      if(entry)entry.mass++;else out.set(key,{dice,mass:1});
      return;
    }
    for(let d=1;d<=6;d++){noise[i]=d;visit(i+1);}
  }
  visit(0);
  assert.equal(sum([...out.values()].map(x=>x.mass)),W);
  return [...out.values()];
}
export function scorePairReachability(seed,audit=false,withBranches=false){
  const {guide}=cachedV1Guide(),p=reachFirstRoll(seed,guide,11,audit);
  const first=guide(p),zero=()=>Object.fromEntries(design.budgets.map(k=>[k,{optimal:0,marginal:0}]));
  if(first.type==='SCORE_NOW')return {seed,total:0,secondHolds:0,early:zero(),late:zero(),planMs:0,...(withBranches?{branches:[],card:p.scorecard}:{})};
  const started=performance.now();
  const plans=[1,2].map(adaptiveTurns=>makeTurnPolicy(p.scorecard,evaluateFeasibleSchedule({
    ...p,rollsRemaining:1,adaptiveTurns,withStopValues:true,
  }).stopValues));
  const holds=new Map();
  for(const {dice,mass} of orderedFirst(p.currentDice,first.held)){
    const a=guide({...p,currentDice:dice,rollsRemaining:1});
    if(a.type!=='REROLL')continue;
    // The policy only changes score-to-score decisions: whether to reroll,
    // and which dice would be held, are exactly the V1 choices at this stage.
    const key=sorted(a.held).join('');
    if(!holds.has(key))holds.set(key,{held:a.held,mass:0});
    holds.get(key).mass+=mass;
  }
  const whole=new Map(),late=zero(),cache=new Map(),branches=[];
  const setupMs=performance.now()-started;
  for(const {held,mass} of holds.values()){
    const branchStart=performance.now();
    const branch=new Map();let normalizer=0;
    for(const {values,prob} of DIST[5-held.length]){
      const weight=Math.round(prob*W);normalizer+=weight;
      const dice=sorted([...held,...values]),key=dice.join('');
      if(!cache.has(key)){
        const pos={...p,currentDice:dice,rollsRemaining:0},v1=guide(pos);
        const [one,two]=plans.map(plan=>plan(pos,v1).action);
        cache.set(key,v1.category==='sixes'&&two.category==='choice'&&actionId(one)===actionId(two)?
          [actionId(v1),actionId(two)]:null);
      }
      const pair=cache.get(key);
      if(pair){
        add(branch,...pair,weight);
        add(whole,...pair,weight*mass);
      }
    }
    assert.equal(normalizer,W);
    if(withBranches&&branch.size)branches.push({held,mass,edges:[...branch.values()],planMs:setupMs+performance.now()-branchStart});
    for(const k of design.budgets){
      const sel=select([...branch.values()],k);
      for(const field of ['optimal','marginal'])late[k][field]+=sel[field]*mass;
    }
  }
  const es=[...whole.values()],total=sum(es.map(e=>e.mass));
  const early=Object.fromEntries(design.budgets.map(k=>[k,select(es,k)]));
  return {seed,total,secondHolds:holds.size,early,late,planMs:performance.now()-started,...(withBranches?{branches,card:p.scorecard}:{})};
}
function summary(rows){
  assert.deepEqual(rows.map(x=>x.seed),Array.from({length:design.boards},(_,i)=>design.seedBase+i));
  const total=sum(rows.map(r=>r.total));
  assert(total>0&&total<=rows.length*W*W);
  const covered=(k,s,m)=>{
    const mass=sum(rows.map(r=>r[s][k][m]));
    assert(mass<=total);
    return {conditional:mass/total,perTurn:mass/(W*W*rows.length)};
  };
  const time=rows.filter(r=>r.planMs).map(r=>r.planMs).sort((a,b)=>a-b);
  return {boards:rows.length,eligible:rows.filter(r=>r.total>0).length,
    opportunityPerTurn:total/(W*W*rows.length),medianFullAuditMs:time[Math.ceil(time.length/2)-1],
    coverage:design.budgets.map(k=>({k,earlyOptimal:covered(k,'early','optimal'),lateOptimal:covered(k,'late','optimal'),
      earlyMarginal:covered(k,'early','marginal'),lateMarginal:covered(k,'late','marginal')}))};
}
function checks(){
  const data=[['s1','c1',7],['s1','c2',6],['s2','c2',5],['s2','c3',4],['s3','c3',6]]
    .map(([l,r,mass])=>({l,r,mass})),all=['s1','s2','s3','c1','c2','c3'];
  for(const k of design.budgets){
    let best=0;
    for(let b=1;b<(1<<all.length);b++){
      const group=new Set(all.filter((_,i)=>b&(1<<i)));
      if(group.size<=k)best=Math.max(best,captureWeight(data,group));
    }
    assert.equal(select(data,k).optimal,best);
  }
  assert.deepEqual(select([],4),{optimal:0,marginal:0});
}
const invoked=!isMainThread?workerData?.kind!=='score-pair-deadline':process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url;
const simulate=i=>scorePairReachability(design.seedBase+i,i%16===0);
if(invoked&&!isMainThread)parentPort.postMessage(Array.from({length:design.boards},(_,i)=>i)
  .flatMap(i=>i%design.workers===workerData?[simulate(i)]:[]));
else if(invoked&&process.argv[2]==='--frozen'){
  checks();const f=file('eleven-turn-score-pair-prefetch');assert.deepEqual(f.design,design);
  assert.deepEqual(f.summary,summary(f.rows));console.log('PASS: frozen exact reachability and optimal budget allocation');
}else if(invoked){
  checks();
  const chunks=await Promise.all(Array.from({length:design.workers},(_,i)=>new Promise((res,rej)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:i});
    w.once('message',res);w.once('error',rej);w.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=chunks.flat().sort((a,b)=>a.seed-b.seed);
  console.log(JSON.stringify({design,summary:summary(rows)},null,2).slice(0,-2)+',\n  "rows": [\n'+
    rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
