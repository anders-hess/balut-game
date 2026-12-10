import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread,parentPort,Worker,workerData } from 'node:worker_threads';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { reachFirstRoll,v1TerminalMass } from './eight-turn-expectation.mjs';
import { precomputeExactImpact } from './pre-roll-exact-impact.mjs';


const design={base:812386000,boards:32,workers:6,cap:250000,maxMs:6000,headStarts:[0,2500,6000],postScore:[0,1000,2500,5000]};
const sum=xs=>xs.reduce((a,b)=>a+b,0);
function trial(binary,i){
  const seed=design.base+i,nextTurns=i%4<2?9:10,{guide}=cachedV1Guide();
  const previous=reachFirstRoll(seed,guide,nextTurns+1,i%12===0);
  const next=reachFirstRoll(seed,guide,nextTurns);
  const ahead=()=>{
    const started=performance.now(),{leaves}=v1TerminalMass(previous,guide);
    const options=[...leaves].map(([id,{card,count}])=>({id,card,mass:Number(count)}))
      .sort((a,b)=>b.mass-a.mass||a.id.localeCompare(b.id));
    const attempts=[],exact=new Map();
    for(const {id,card} of options.slice(0,2)){
      const left=Math.floor(design.maxMs-(performance.now()-started));
      if(left<=0)break;
      const report=precomputeExactImpact(binary,card,design.cap,left),elapsedMs=performance.now()-started;
      const status=report.status==='SOLVED_INTEGER'&&elapsedMs>design.maxMs?'DEADLINE':report.status;
      if(status==='SOLVED_INTEGER')exact.set(id,report);
      attempts.push({id,elapsedMs,status});
    }
    const matches=options.filter(x=>JSON.stringify(x.card)===JSON.stringify(next.scorecard));
    assert.equal(matches.length,1);
    const actual=matches[0].id;
    const hit=exact.get(actual);
    if(!hit&&exact.size)assert.throws(()=>exact.values().next().value.values(next),/stale pre-roll/);
    return {attempts,actual,hit};
  };
  const after=()=>{
    const start=performance.now();
    const fallback=precomputeExactImpact(binary,next.scorecard,design.cap,design.maxMs);
    const ms=performance.now()-start;
    return {fallback,ms,status:fallback.status==='SOLVED_INTEGER'&&ms>design.maxMs?'DEADLINE':fallback.status};
  };
  // Rotate order to avoid giving either variant the first subprocess systematically.
  let a,b;
  if(i%2){b=after();a=ahead();}else{a=ahead();b=after();}
  let parity=0;
  if(a.hit&&b.status==='SOLVED_INTEGER'){
    const left=a.hit.values(next),right=b.fallback.values(next);
    assert.deepEqual(left,right);
    parity=Object.keys(left.actions).length;
  }
  return {seed,nextTurns,actual:a.actual,attempts:a.attempts,baseline:{ms:b.ms,status:b.status},parity};
}
function ready(status,ms,window){
  return status==='SOLVED_INTEGER'&&ms<=window;
}
function replay(row,headStart,postScore){
  const prepared=row.attempts.some(a=>a.id===row.actual&&ready(a.status,a.elapsedMs,headStart));
  const baseline=ready(row.baseline.status,row.baseline.ms,postScore);
  return {prepared,baseline,combined:prepared||baseline};
}
function checks(){
  const row={actual:'b',attempts:[{id:'a',elapsedMs:1,status:'SOLVED_INTEGER'},
    {id:'b',elapsedMs:3,status:'SOLVED_INTEGER'}],baseline:{ms:5,status:'SOLVED_INTEGER'}};
  assert.deepEqual(replay(row,2,4),{prepared:false,baseline:false,combined:false});
  assert.deepEqual(replay(row,3,4),{prepared:true,baseline:false,combined:true});
  assert.deepEqual(replay(row,0,5),{prepared:false,baseline:true,combined:true});
}
function summary(rows){
  assert.deepEqual(rows.map(r=>r.seed),Array.from({length:design.boards},(_,i)=>design.base+i));
  const valid=s=>['SOLVED_INTEGER','STATE_LIMIT','TIMEOUT','DEADLINE'].includes(s);
  for(const r of rows){
    assert(valid(r.baseline.status)&&r.baseline.ms>0);
    assert(r.attempts.length<=2&&new Set(r.attempts.map(a=>a.id)).size===r.attempts.length);
    for(const [j,a] of r.attempts.entries()){
      assert(valid(a.status)&&a.elapsedMs>0&&(j===0||a.elapsedMs>=r.attempts[j-1].elapsedMs));
      if(a.status==='SOLVED_INTEGER')assert(a.elapsedMs<=design.maxMs);
    }
    if(r.parity)assert(replay(r,design.maxMs,design.maxMs).prepared&&replay(r,design.maxMs,design.maxMs).baseline);
  }
  return {rows:rows.length,matchedActionValues:sum(rows.map(r=>r.parity)),
    byTurn:[9,10].map(nextTurns=>{
      const g=rows.filter(r=>r.nextTurns===nextTurns);
      return {nextTurns,boards:g.length,byWindow:design.headStarts.flatMap(headStart=>design.postScore.map(postScore=>{
        const reports=g.map(r=>replay(r,headStart,postScore));
        const count=k=>reports.filter(r=>r[k]).length;
        const prepWork=sum(g.map(r=>Math.min(headStart,r.attempts.at(-1)?.elapsedMs??0)))/g.length;
        return {headStart,postScore,prepared:count('prepared'),afterOnly:count('baseline'),
          combined:count('combined'),meanAheadElapsedMs:prepWork};
      }))};
    })};
}
if(!isMainThread){
  const [binary,worker]=workerData;
  parentPort.postMessage(Array.from({length:design.boards},(_,i)=>i)
    .flatMap(i=>Math.floor(i/2)%design.workers===worker?[trial(binary,i)]:[]));
}else if(process.argv[2]==='--frozen'){
  checks();
  const f=JSON.parse(readFileSync(new URL('./scored-prefetch-vs-after-results.json',import.meta.url)));
  assert.deepEqual(f.design,design);assert.deepEqual(f.summary,summary(f.rows));
  console.log('PASS: frozen paired prep coverage and exact handoff parity');
}else{
  checks();
  const args=process.argv.slice(2);assert.equal(args.length,1);
  const chunks=await Promise.all(Array.from({length:design.workers},(_,w)=>new Promise((res,rej)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[args[0],w]});
    worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=chunks.flat().sort((a,b)=>a.seed-b.seed);
  console.log(JSON.stringify({design,summary:summary(rows)},null,2).slice(0,-2)+',\n  "rows": [\n'+
    rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
