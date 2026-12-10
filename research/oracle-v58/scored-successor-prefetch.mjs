import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread,parentPort,Worker,workerData } from 'node:worker_threads';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { reachFirstRoll,v1TerminalMass } from './eight-turn-expectation.mjs';
import { precomputeExactImpact } from './pre-roll-exact-impact.mjs';
import { nativeProbe } from './native-tail-probe.mjs';

const design={base:812385000,boards:32,workers:6,cap:250000,maxMs:6000,windows:[1000,2500,5000,6000]};
const D=7776**2,sum=xs=>xs.reduce((a,b)=>a+b,0);
function trial(binary,i){
  const seed=design.base+i,nextTurns=i%4<2?9:10,{guide}=cachedV1Guide();
  const previous=reachFirstRoll(seed,guide,nextTurns+1,i%12===0);
  const started=performance.now(),{leaves}=v1TerminalMass(previous,guide);
  const options=[...leaves].map(([id,{card,count}])=>({id,card,mass:Number(count)}))
    .sort((a,b)=>b.mass-a.mass||a.id.localeCompare(b.id));
  const planMs=performance.now()-started;
  const attempts=[],exact=new Map();
  for(const {id,card,mass} of options.slice(0,2)){
    const left=Math.floor(design.maxMs-(performance.now()-started));
    if(left<=0)break;
    const plan=precomputeExactImpact(binary,card,design.cap,left),elapsedMs=performance.now()-started;
    assert(['SOLVED_INTEGER','STATE_LIMIT','TIMEOUT'].includes(plan.status));
    const status=elapsedMs>design.maxMs&&plan.status==='SOLVED_INTEGER'?'DEADLINE':plan.status;
    if(status==='SOLVED_INTEGER')exact.set(id,plan);
    attempts.push({id,mass,elapsedMs,status});
  }
  // Recover the scored successor only after prediction and preparation.
  const next=reachFirstRoll(seed,guide,nextTurns);
  const matches=options.filter(x=>JSON.stringify(x.card)===JSON.stringify(next.scorecard));
  assert.equal(matches.length,1);
  const actual=matches[0].id;
  let coldChecks=0;
  if(exact.has(actual)){
    const plan=exact.get(actual);
    assert.equal(plan.report(next).method,'exact');
    if(i%3===0){
      const base=nativeProbe(binary,next,design.cap,24000,{maxTurns:10}),warm=plan.values(next);
      assert.equal(base.status,'SOLVED_INTEGER');
      assert.equal(base.denominator,warm.denominator);
      assert.deepEqual(base.actions,warm.actions);
      coldChecks=Object.keys(base.actions).length;
    }
  }else if(exact.size){
    const first=exact.values().next().value;
    assert.throws(()=>first.values(next),/stale pre-roll/);
  }
  return {seed,nextTurns,actual,planMs,options:options.length,top:options.slice(0,2).map(({id,mass})=>({id,mass})),
    attempts,coldChecks};
}
function summary(rows){
  assert.deepEqual(rows.map(r=>r.seed),Array.from({length:design.boards},(_,i)=>design.base+i));
  for(const r of rows){
    assert(r.options>=1&&r.top.length===Math.min(2,r.options));
    assert(sum(r.top.map(x=>x.mass))<=D);
    for(const [j,a] of r.attempts.entries()){
      assert.deepEqual([a.id,a.mass],[r.top[j].id,r.top[j].mass]);
      assert(a.elapsedMs>=r.planMs&&(j===0||a.elapsedMs>=r.attempts[j-1].elapsedMs));
      if(a.status==='SOLVED_INTEGER')assert(a.elapsedMs<=design.maxMs);
    }
    if(r.coldChecks)assert(r.attempts.some(a=>a.id===r.actual&&a.status==='SOLVED_INTEGER'));
  }
  const metrics=(group,ms,k)=>{
    const completed=r=>r.attempts.slice(0,k).filter(a=>a.status==='SOLVED_INTEGER'&&a.elapsedMs<=ms);
    return {weighted:sum(group.flatMap(r=>completed(r).map(x=>x.mass)))/(group.length*D),
      realized:group.filter(r=>completed(r).some(x=>x.id===r.actual)).length};
  };
  return {rows:rows.length,coldChecks:sum(rows.map(r=>r.coldChecks)),
    attempts:Object.fromEntries(['SOLVED_INTEGER','STATE_LIMIT','TIMEOUT','DEADLINE']
      .map(s=>[s,rows.flatMap(r=>r.attempts).filter(a=>a.status===s).length])),
    byTurn:[9,10].map(nextTurns=>{
      const g=rows.filter(r=>r.nextTurns===nextTurns);
      return {nextTurns,boards:g.length,ceilings:[1,2].map(k=>sum(g.flatMap(r=>r.top.slice(0,k).map(a=>a.mass)))/(g.length*D)),
        availability:design.windows.map(ms=>({ms,top:metrics(g,ms,1),two:metrics(g,ms,2)}))};
    })};
}
if(!isMainThread){
  const [binary,worker]=workerData;
  parentPort.postMessage(Array.from({length:design.boards},(_,i)=>i)
    .flatMap(i=>Math.floor(i/2)%design.workers===worker?[trial(binary,i)]:[]));
}else if(process.argv[2]==='--frozen'){
  const f=JSON.parse(readFileSync(new URL('./scored-successor-prefetch-results.json',import.meta.url)));
  assert.deepEqual(f.design,design);assert.deepEqual(f.summary,summary(f.rows));
  console.log('PASS: frozen exact reachability, deadline availability and stale guards');
}else{
  const args=process.argv.slice(2);assert.equal(args.length,1);
  const chunks=await Promise.all(Array.from({length:design.workers},(_,w)=>new Promise((res,rej)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[args[0],w]});
    worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=chunks.flat().sort((a,b)=>a.seed-b.seed);
  console.log(JSON.stringify({design,summary:summary(rows)},null,2).slice(0,-2)+',\n  "rows": [\n'+
    rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
