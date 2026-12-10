import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread,parentPort,Worker,workerData } from 'node:worker_threads';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { reachFirstRoll } from './eight-turn-expectation.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { precomputeExactImpact,rollCases } from './pre-roll-exact-impact.mjs';

const design={base:812384000,boards:24,workers:6,cap:250000,timeout:24000,windows:[1000,2500,5000]};
const p=(xs,q)=>[...xs].sort((a,b)=>a-b)[Math.ceil(q*xs.length)-1]??null;
const sum=xs=>xs.reduce((a,b)=>a+b,0);
function sample(binary,i){
  const seed=design.base+i,turns=i%4<2?9:10,{guide}=cachedV1Guide();
  const root={...reachFirstRoll(seed,guide,turns,i%12===0),turnsRemaining:turns};
  const timed=f=>{const t=performance.now(),q=f();return {q,ms:performance.now()-t};};
  const cold=()=>timed(()=>nativeProbe(binary,root,design.cap,design.timeout,{maxTurns:10}));
  const prep=()=>timed(()=>precomputeExactImpact(binary,root.scorecard,design.cap,design.timeout));
  const [a,b]=i%2?[cold(),prep()]:[prep(),cold()].reverse();
  assert.equal(a.q.status,b.q.status);
  const row={seed,turns,status:a.q.status,coldMs:a.ms,prepMs:b.ms};
  if(a.q.status!=='SOLVED_INTEGER'){assert.equal(a.q.status,'STATE_LIMIT');return row;}
  assert.equal(a.q.states,b.q.states);
  const verify=(pos,r)=>{
    const s=b.q.values(pos);
    assert.equal(r.status,'SOLVED_INTEGER');
    assert.equal(s.denominator,r.denominator);assert.deepEqual(s.actions,r.actions);
    return Object.keys(s.actions).length;
  };
  let parity=verify(root,a.q);
  if(i%3===0)for(const rollsRemaining of [0,1,2]){
    const pos={...root,rollsRemaining,currentDice:rollCases[(31*i+71*rollsRemaining+7)%252]};
    parity+=verify(pos,nativeProbe(binary,pos,design.cap,design.timeout,{maxTurns:10}));
  }
  if(i%4===0){
    const entry=Object.keys(root.scorecard).find(c=>root.scorecard[c].includes(null)),scorecard={...root.scorecard,[entry]:root.scorecard[entry].slice()};
    scorecard[entry][scorecard[entry].indexOf(null)]=0;
    assert.throws(()=>b.q.values({...root,scorecard}),/stale pre-roll/);
    const values=b.q.values(root);delete values.actions[Object.keys(values.actions)[0]];
    verify(root,a.q);
  }
  let plays=0;const start=performance.now();
  for(const currentDice of rollCases)for(const rollsRemaining of [0,1,2]){
    const report=b.q.report({...root,currentDice,rollsRemaining});
    assert.equal(report.method,'exact');
    plays++;
  }
  const lookupMs=(performance.now()-start)/plays;
  return {...row,parity,plays,lookupMs,bytes:b.q.bytes};
}
function summary(rows){
  assert.deepEqual(rows.map(r=>r.seed),Array.from({length:design.boards},(_,i)=>design.base+i));
  const solved=rows.filter(r=>r.status==='SOLVED_INTEGER');
  assert(rows.every((r,i)=>r.turns===(i%4<2?9:10)&&['SOLVED_INTEGER','STATE_LIMIT'].includes(r.status)));
  assert(solved.every(r=>r.parity>0&&r.plays===756&&r.bytes>0&&r.lookupMs>0));
  return {roots:rows.length,solved:solved.length,capped:rows.length-solved.length,exactActionChecks:sum(solved.map(r=>r.parity)),
    reportsRendered:sum(solved.map(r=>r.plays)),medianReportMs:p(solved.map(r=>r.lookupMs),.5),
    medianSerializedBytes:p(solved.map(r=>r.bytes),.5),
    byTurn:[9,10].map(turns=>{
      const a=rows.filter(r=>r.turns===turns),ok=a.filter(r=>r.status==='SOLVED_INTEGER');
      return {turns,solved:ok.length,medianPrepMs:p(ok.map(r=>r.prepMs),.5),medianColdMs:p(ok.map(r=>r.coldMs),.5),
        ready:design.windows.map(ms=>({ms,count:ok.filter(r=>r.prepMs<=ms).length,from:a.length}))};
    })};
}
if(!isMainThread){
  const [binary,worker]=workerData;
  parentPort.postMessage(Array.from({length:design.boards},(_,i)=>i).flatMap(i=>Math.floor(i/2)%design.workers===worker?[sample(binary,i)]:[]));
}else if(process.argv[2]==='--frozen'){
  const f=JSON.parse(readFileSync(new URL('./nine-ten-preroll-audit-results.json',import.meta.url)));
  assert.deepEqual(f.design,design);assert.deepEqual(f.summary,summary(f.rows));
  console.log('PASS: frozen pre-roll equality, coverage and reporting');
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
