import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { isMainThread,parentPort,Worker,workerData } from 'node:worker_threads';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calcTotals } from '../../src/logic/scoring.js';
import { reachFirstRoll } from './eight-turn-expectation.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { actionId } from './rollout-screen.mjs';

const design={base:812380000,boards:40,workers:5,steps:[
  {turns:11,cap:250000,deadline:5000},{turns:10,cap:250000,deadline:5000},
  {turns:9,cap:150000,deadline:3500},{turns:8,cap:100000,deadline:2500},
  {turns:7,cap:250000,deadline:10000}
]};
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const pct=(xs,p)=>[...xs].sort((a,b)=>a-b)[Math.ceil(xs.length*p)-1]??null;
function count(binary,p,cap,timeout){
  const c=p.scorecard,{categoryTotals,totalSmall}=calcTotals(c);
  const a=[...CATEGORIES.map(k=>c[k].filter(v=>v===null).length),
    ...['fours','fives','sixes','choice'].map(k=>categoryTotals[k]),
    ...['straight','fullHouse','balut'].map(k=>c[k].filter(v=>v>0).length),
    totalSmall,...p.currentDice,p.rollsRemaining,cap].map(String);
  const r=spawnSync(binary,a,{encoding:'utf8',timeout});
  if(r.error?.code==='ETIMEDOUT')return {status:'COUNT_TIMEOUT'};
  assert.ifError(r.error);assert.equal(r.status,0,r.stderr);
  const out=JSON.parse(r.stdout);
  assert(out.status==='FITS_COUNT'?out.states<=cap:out.status==='EXCEEDS_COUNT'&&out.states===cap+1);
  return out;
}
function request(counter,binary,p,v1,{turns,cap,deadline}){
  const start=performance.now(),elapsed=()=>performance.now()-start;
  const left=()=>Math.floor(deadline-elapsed());
  const done=(status,q,pre)=>{
    const ms=elapsed();
    if(status==='SOLVED_INTEGER'&&ms<=deadline){
      assert(q.denominator===7776n**BigInt(3*(turns-1)+2)&&Object.hasOwn(q.actions,v1));
      const vals=Object.entries(q.actions),best=vals.reduce((m,[,n])=>n>m?n:m,vals[0][1]);
      return {turns,status,ms,v1,states:q.states,...(pre?{pre}:{}),actions:vals.length,
        winner:vals.find(([,n])=>n===best)[0],gap:String(best-q.actions[v1])};
    }
    return {turns,status:status==='SOLVED_INTEGER'?'DEADLINE':status,ms,v1,...(pre?{pre}:{})};
  };
  const pre=turns>=10?count(counter,p,cap,Math.min(1500,left())):null;
  if(pre?.status==='EXCEEDS_COUNT')return done('STATE_LIMIT',null,pre);
  if(left()<=0)return done('DEADLINE',null,pre);
  const q=nativeProbe(binary,p,cap,left(),{maxTurns:11});
  if(pre?.status==='FITS_COUNT'&&q.status==='SOLVED_INTEGER')assert.equal(pre.states,q.states);
  return done(q.status,q,pre);
}
function row(counter,binary,i){
  const seed=design.base+i,{guide}=cachedV1Guide(),steps=[];
  for(const s of design.steps){
    // Prefix remains V1 until exact advice first becomes available.
    const p=reachFirstRoll(seed,guide,s.turns,i%12===0);
    const v1=actionId(guide(p)),r=request(counter,binary,p,v1,s);
    steps.push(r);
    if(r.status==='SOLVED_INTEGER')break;
  }
  return {seed,steps};
}
const gain=r=>Number(BigInt(r.gap))/Number(7776n**BigInt(3*(r.turns-1)+2));
function summary(rows){
  assert.deepEqual(rows.map(r=>r.seed),Array.from({length:design.boards},(_,i)=>design.base+i));
  for(const r of rows){
    assert(r.steps.length>=1&&r.steps.length<=design.steps.length);
    for(const [i,s] of r.steps.entries()){
      const cfg=design.steps[i];assert.equal(s.turns,cfg.turns);
      assert(Number.isFinite(s.ms)&&s.ms>0);
      assert(['SOLVED_INTEGER','DEADLINE','TIMEOUT','STATE_LIMIT'].includes(s.status));
      if(s.status==='SOLVED_INTEGER'){
        assert.equal(i,r.steps.length-1);assert(s.ms<=cfg.deadline&&s.states<=cfg.cap);
        assert(BigInt(s.gap)>=0n&&s.actions>=1);
        if(s.v1===s.winner)assert.equal(s.gap,'0');
      }else assert(!s.gap&&!s.winner&&(i<r.steps.length-1||s.turns===7));
      if(s.pre?.status==='EXCEEDS_COUNT')assert(s.status==='STATE_LIMIT');
    }
  }
  return {boards:rows.length,unresolved:rows.filter(r=>r.steps.at(-1).status!=='SOLVED_INTEGER').length,
    requests:design.steps.map(cfg=>{
      const all=rows.flatMap(r=>r.steps.filter(s=>s.turns===cfg.turns));
      const solved=all.filter(s=>s.status==='SOLVED_INTEGER');
      return {turns:cfg.turns,asked:all.length,solved:solved.length,
        hitCap:all.filter(s=>s.status==='STATE_LIMIT').length,
        hitDeadline:all.filter(s=>['DEADLINE','TIMEOUT'].includes(s.status)).length,
        countTimeouts:all.filter(s=>s.pre?.status==='COUNT_TIMEOUT').length,
        strict:solved.filter(s=>BigInt(s.gap)>0n).length,
        meanGainOnSolved:solved.length?sum(solved.map(gain))/solved.length:null,
        medianMs:pct(all.map(s=>s.ms),.5),p95Ms:pct(all.map(s=>s.ms),.95),
        medianSolvedMs:pct(solved.map(s=>s.ms),.5)};
    })};
}
if(!isMainThread){
  const [counter,binary,w]=workerData;
  parentPort.postMessage(Array.from({length:design.boards},(_,i)=>i)
    .flatMap(i=>i%design.workers===w?[row(counter,binary,i)]:[]));
}else if(process.argv[2]==='--frozen'){
  const f=JSON.parse(readFileSync(new URL('./eleven-turn-timed-route-results.json',import.meta.url)));
  assert.deepEqual(f.design,design);assert.deepEqual(f.summary,summary(f.rows));
  console.log('PASS: deadline, exact fallback and first-action gains');
}else{
  const args=process.argv.slice(2);assert.equal(args.length,2);
  const chunks=await Promise.all(Array.from({length:design.workers},(_,w)=>new Promise((res,rej)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[...args,w]});
    worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=chunks.flat().sort((a,b)=>a.seed-b.seed);
  console.log(JSON.stringify({design,summary:summary(rows)},null,2).slice(0,-2)+',\n  "rows": [\n'+
    rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
