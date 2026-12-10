import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calcTotals, getTargetColumn } from '../../src/logic/scoring.js';
import { ExactBoundaryLimit, tenTurnScorePairValues } from './boundary-batch-values.mjs';
import { scorePairReachability } from './eleven-turn-score-pair-prefetch.mjs';

const design={base:812379000,boards:48,workers:5,cap:125000,deadlines:[1000,3000,6000,9000]};
const D=7776n**30n,W=7776,H=design.deadlines.at(-1);
const sum=xs=>xs.reduce((s,n)=>s+n,0);
function successor(card,id){
  const [,cat,s]=id.split(':'),score=Number(s),target=getTargetColumn(card,cat,score);
  assert(target>=0);
  const row=card[cat].slice();
  assert.equal(row[target],null);
  row[target]=score;
  return {...card,[cat]:row};
}
function count(counter,card,timeout){
  const {categoryTotals,totalSmall}=calcTotals(card);
  const args=[...CATEGORIES.map(c=>card[c].filter(x=>x===null).length),
    ...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
    ...['straight','fullHouse','balut'].map(c=>card[c].filter(x=>x>0).length),
    totalSmall,1,2,3,4,5,2,design.cap].map(String);
  const r=spawnSync(counter,args,{encoding:'utf8',timeout});
  if(r.error?.code==='ETIMEDOUT')return 'TIME_LIMIT';
  assert.ifError(r.error);
  assert.equal(r.status,0,r.stderr);
  const {status,states}=JSON.parse(r.stdout);
  assert(status==='FITS_COUNT'?states<=design.cap:status==='EXCEEDS_COUNT'&&states===design.cap+1);
  return status;
}
function probe(counter,binary,card,b){
  // K=2: select just the largest complete pair without looking at exact values.
  const e=[...b.edges].sort((a,c)=>c.mass-a.mass||(a.l+'|'+a.r).localeCompare(c.l+'|'+c.r))[0];
  const cards=[e.l,e.r].map(id=>successor(card,id));
  const start=performance.now(),elapsed=()=>b.planMs+performance.now()-start;
  const left=()=>Math.floor(H-elapsed());
  const res={held:b.held,l:e.l,r:e.r,mass:b.mass*e.mass,planMs:b.planMs};
  const done=(status,n=null)=>({...res,status,n,elapsedMs:elapsed()});
  for(const c of cards){
    if(left()<=0)return done('TIME_LIMIT');
    const status=count(counter,c,left());
    if(status!=='FITS_COUNT')return done(status);
  }
  if(left()<=0)return done('TIME_LIMIT');
  try{
    const r=tenTurnScorePairValues(binary,cards,{mode:'shared',cap:design.cap,timeout:left()});
    assert.equal(r.denominator,D);
    return elapsed()<=H?done('EXACT',r.numerators.map(String)):done('TIME_LIMIT');
  }catch(e){
    if(!(e instanceof ExactBoundaryLimit))throw e;
    return done(e.reason);
  }
}
function ready(p,ms){
  return p.status==='EXACT'&&p.elapsedMs<=ms;
}
function shouldSwitch(p){
  return BigInt(p.n[1])>BigInt(p.n[0]);
}
function checks(){
  const miss={status:'TIME_LIMIT',elapsedMs:1000,n:null};
  const hit={status:'EXACT',elapsedMs:1000,n:['7','8']};
  assert(!ready(miss,1000)&&!ready(hit,999)&&ready(hit,1000)&&shouldSwitch(hit));
  assert(!shouldSwitch({...hit,n:['8','7']})&&!shouldSwitch({...hit,n:['7','7']}));
}
function summarize(rows){
  assert.deepEqual(rows.map(r=>r.seed),Array.from({length:design.boards},(_,i)=>design.base+i));
  const total=sum(rows.map(r=>r.total)),all=rows.flatMap(r=>r.probes),possible=sum(all.map(p=>p.mass));
  assert(total>=possible&&possible>0);
  assert(all.every(p=>Number.isSafeInteger(p.mass)&&p.mass>0&&p.planMs<=p.elapsedMs));
  assert(all.every(p=>p.status==='EXACT'?p.n?.length===2&&p.elapsedMs<=H:
    p.n===null&&['EXCEEDS_COUNT','STATE_LIMIT','TIME_LIMIT'].includes(p.status)));
  const rate=mass=>({conditional:mass/total,perTurn:mass/(rows.length*W*W)});
  const deadlines=design.deadlines.map(ms=>{
    const yes=all.filter(p=>ready(p,ms)),switches=yes.filter(shouldSwitch);
    const gain=switches.reduce((s,p)=>s+(BigInt(p.n[1])-BigInt(p.n[0]))*BigInt(p.mass),0n);
    return {ms,finished:yes.length,hits:rate(sum(yes.map(p=>p.mass))),
      chooseChoice:rate(sum(switches.map(p=>p.mass))),keepSixes:yes.length-switches.length,
      expectedGainPerTurn:Number(gain)/Number(D*BigInt(rows.length*W*W))};
  });
  const stat=s=>all.filter(p=>p.status===s).length;
  return {boards:rows.length,eligible:rows.filter(r=>r.total).length,probes:all.length,
    rejectedByCount:stat('EXCEEDS_COUNT'),cappedInSolver:stat('STATE_LIMIT'),timedOut:stat('TIME_LIMIT'),
    opportunityPerTurn:rate(total).perTurn,unlimitedComputeK2Ceiling:rate(possible),deadlines};
}
if(!isMainThread){
  const {counter,binary,worker}=workerData;
  parentPort.postMessage(Array.from({length:design.boards},(_,i)=>i).flatMap(i=>{
    if(i%design.workers!==worker)return [];
    const {seed,total,card,branches}=scorePairReachability(design.base+i,i%16===0,true);
    return [{seed,total,probes:branches.map(b=>probe(counter,binary,card,b))}];
  }));
}else if(process.argv[2]==='--frozen'){
  checks();
  const f=JSON.parse(readFileSync(new URL('./eleven-turn-score-pair-deadline-results.json',import.meta.url)));
  assert.deepEqual(f.design,design);
  assert.deepEqual(f.summary,summarize(f.rows));
  console.log('PASS: frozen weighted deadline coverage and strictly positive switches');
}else{
  checks();
  const [counter,binary]=process.argv.slice(2);
  assert(counter&&binary);
  const chunks=await Promise.all(Array.from({length:design.workers},(_,worker)=>new Promise((res,rej)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:{kind:'score-pair-deadline',counter,binary,worker}});
    w.once('message',res);w.once('error',rej);w.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=chunks.flat().sort((a,b)=>a.seed-b.seed);
  console.log(JSON.stringify({design,summary:summarize(rows)},null,2).slice(0,-2)+',\n  "rows": [\n'+
    rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
