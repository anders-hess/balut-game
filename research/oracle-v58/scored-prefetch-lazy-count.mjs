import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { isMainThread,parentPort,Worker,workerData } from 'node:worker_threads';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calcTotals } from '../../src/logic/scoring.js';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { reachFirstRoll,v1TerminalMass } from './eight-turn-expectation.mjs';
import { precomputeExactImpact } from './pre-roll-exact-impact.mjs';

const design={base:812389000,boards:40,workers:6,cap:250000,deadline:4000,countTimeout:750,overhead:100,msPerState:.026,minTimeForAnotherCount:400};
const D=7776**2,sum=xs=>xs.reduce((a,b)=>a+b,0);
function count(binary,card,timeout){
  const {categoryTotals,totalSmall}=calcTotals(card);
  const a=[...CATEGORIES.map(c=>card[c].filter(v=>v===null).length),
    ...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
    ...['straight','fullHouse','balut'].map(c=>card[c].filter(v=>v>0).length),
    totalSmall,1,1,1,1,1,2,design.cap].map(String);
  const r=spawnSync(binary,a,{encoding:'utf8',timeout});
  if(r.error?.code==='ETIMEDOUT')return {status:'COUNT_TIMEOUT'};
  assert.ifError(r.error);assert.equal(r.status,0,r.stderr);
  const out=JSON.parse(r.stdout);
  assert(out.status==='FITS_COUNT'?out.states<=design.cap:out.status==='EXCEEDS_COUNT'&&out.states===design.cap+1);
  return out;
}
function choose(options,budget){
  let best=[],mass=0;
  for(let i=0;i<options.length;i++)for(let j=i;j<options.length;j++){
    const a=options[i],b=options[j],group=i===j?[a]:[a,b];
    const m=sum(group.map(x=>x.mass));
    if(sum(group.map(x=>x.cost))<=budget&&m>mass){best=group;mass=m;}
  }
  return best.sort((a,b)=>b.mass/b.cost-a.mass/a.cost||a.id.localeCompare(b.id));
}
function checks(){
  const o=[{id:'a',mass:9,cost:8},{id:'b',mass:6,cost:4},{id:'c',mass:5,cost:4}];
  assert.deepEqual(choose(o,8).map(x=>x.id),['b','c']);
  assert.deepEqual(choose(o,7).map(x=>x.id),['b']);
  assert.deepEqual(choose(o,3),[]);
}
function probe(counter,binary,previous,guide,lazy){
  const t=performance.now(),elapsed=()=>performance.now()-t,left=()=>Math.floor(design.deadline-elapsed());
  const {leaves}=v1TerminalMass(previous,guide);
  const options=[...leaves].map(([id,{card,count}])=>({id,card,mass:Number(count)}))
    .sort((a,b)=>b.mass-a.mass||a.id.localeCompare(b.id)).slice(0,2);
  const counts=[],attempts=[],exact=new Map();
  let planningMs=elapsed();
  const counted=o=>{
    const time=left();
    if(time<=0)return null;
    const start=performance.now();
    const c=count(counter,o.card,Math.min(design.countTimeout,time));
    planningMs+=performance.now()-start;
    counts.push({id:o.id,...c});
    return c.status==='FITS_COUNT'?{...o,states:c.states,cost:design.overhead+design.msPerState*c.states}:null;
  };
  const solve=({id,card,mass,states})=>{
    const time=left();
    if(time<=0)return;
    const result=precomputeExactImpact(binary,card,design.cap,time),ms=elapsed();
    const status=result.status==='SOLVED_INTEGER'&&ms>design.deadline?'DEADLINE':result.status;
    if(status==='SOLVED_INTEGER'){
      assert.equal(result.states,states);
      exact.set(id,{card,result});
    }
    attempts.push({id,mass,ms,status});
  };
  if(lazy){
    for(const [i,o] of options.entries()){
      if(i&&left()<design.minTimeForAnotherCount)break;
      const c=counted(o);
      if(c&&c.cost<=left())solve(c);
    }
  }else{
    const candidates=options.map(counted).filter(Boolean);
    choose(candidates,left()).forEach(solve);
  }
  return {planningMs,ms:elapsed(),counts,attempts,exact};
}
function sample(counter,binary,i){
  const seed=design.base+i,nextTurns=i%4<2?9:10,{guide}=cachedV1Guide();
  const previous=reachFirstRoll(seed,guide,nextTurns+1,i%12===0);
  let eager,lazy;
  if(i%2){lazy=probe(counter,binary,previous,guide,true);eager=probe(counter,binary,previous,guide,false);}
  else{eager=probe(counter,binary,previous,guide,false);lazy=probe(counter,binary,previous,guide,true);}
  const next=reachFirstRoll(seed,guide,nextTurns);
  let parity=0;
  for(const [id,a] of eager.exact){
    const b=lazy.exact.get(id);
    if(b){
      const p={...next,scorecard:a.card};
      const l=a.result.values(p),r=b.result.values(p);
      assert.deepEqual(l,r);parity+=Object.keys(l.actions).length;
    }
  }
  const tidy=({exact,...fields})=>({...fields,hit:[...exact.values()].some(x=>JSON.stringify(x.card)===JSON.stringify(next.scorecard))});
  return {seed,nextTurns,eager:tidy(eager),lazy:tidy(lazy),parity};
}
function summary(rows){
  assert.deepEqual(rows.map(r=>r.seed),Array.from({length:design.boards},(_,i)=>design.base+i));
  for(const r of rows)for(const mode of ['eager','lazy']){
    const m=r[mode];
    assert(m.attempts.length<=2&&m.ms>=m.planningMs);
    assert(m.attempts.every(a=>a.ms>0&&(a.status!=='SOLVED_INTEGER'||a.ms<=design.deadline)));
    assert(m.counts.length<=2);
  }
  const stats=(g,k)=>{
    const x=g.map(r=>r[k]),a=x.flatMap(r=>r.attempts),solved=a.filter(a=>a.status==='SOLVED_INTEGER');
    return {counts:sum(x.map(r=>r.counts.length)),solved:solved.length,weighted:sum(solved.map(a=>a.mass))/(g.length*D),hits:x.filter(r=>r.hit).length,
      timeouts:a.filter(a=>a.status==='TIMEOUT').length,empty:x.filter(r=>!r.attempts.length).length,
      meanWallMs:sum(x.map(r=>r.ms))/g.length,meanPlanningMs:sum(x.map(r=>r.planningMs))/g.length};
  };
  return {boards:rows.length,matchedActions:sum(rows.map(r=>r.parity)),byTurn:[9,10].map(nextTurns=>{
    const g=rows.filter(r=>r.nextTurns===nextTurns);
    return {nextTurns,boards:g.length,eager:stats(g,'eager'),lazy:stats(g,'lazy')};
  })};
}
if(!isMainThread){
  const [counter,binary,w]=workerData;
  parentPort.postMessage(Array.from({length:design.boards},(_,i)=>i)
    .flatMap(i=>Math.floor(i/2)%design.workers===w?[sample(counter,binary,i)]:[]));
}else if(process.argv[2]==='--frozen'){
  checks();
  const f=JSON.parse(readFileSync(new URL('./scored-prefetch-lazy-count-results.json',import.meta.url)));
  assert.deepEqual(f.design,design);assert.deepEqual(f.summary,summary(f.rows));
  console.log('PASS: frozen lazy-count parity and deadline accounting');
}else{
  checks();
  const args=process.argv.slice(2);assert.equal(args.length,2);
  const chunks=await Promise.all(Array.from({length:design.workers},(_,w)=>new Promise((res,rej)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[...args,w]});
    worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=chunks.flat().sort((a,b)=>a.seed-b.seed);
  console.log(JSON.stringify({design,summary:summary(rows)},null,2).slice(0,-2)+',\n  "rows": [\n'+
    rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
