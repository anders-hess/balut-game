import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread,parentPort,Worker,workerData } from 'node:worker_threads';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { reachFirstRoll } from './eight-turn-expectation.mjs';
import { nativeProbe } from './native-tail-probe.mjs';

const design={base:812382000,boards:36,workers:6,cap:250000,timeout:24000};
const modes=['struct','packedHash','flat'];
const orders=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
const horizon=i=>i%12<6?9:10;
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const p=(xs,q)=>[...xs].sort((a,b)=>a-b)[Math.ceil(q*xs.length)-1]??null;
function sample(binaries,i){
  const seed=design.base+i,turns=horizon(i),{guide}=cachedV1Guide();
  const pos=reachFirstRoll(seed,guide,turns,i%12===0);
  const order=orders[i%6],results={};
  let reference;
  for(const k of order){
    const t=performance.now(),q=nativeProbe(binaries[k],pos,design.cap,design.timeout,{maxTurns:10,withStopValues:true}),
      ms=performance.now()-t;
    assert(['SOLVED_INTEGER','STATE_LIMIT'].includes(q.status));
    assert(Number.isInteger(q.peakRSSKiB)&&q.peakRSSKiB>0);
    if(reference)for(const field of ['status','states','denominator','actions','stopValues'])assert.deepEqual(q[field],reference[field]);
    else reference=q;
    results[modes[k]]={ms,rss:q.peakRSSKiB};
  }
  return {seed,turns,first:modes[order[0]],status:reference.status,results,...(reference.actions?{
    states:reference.states,actions:Object.keys(reference.actions).length,successors:Object.keys(reference.stopValues).length,
  }:{})};
}
function summary(rows){
  assert.deepEqual(rows.map(r=>r.seed),Array.from({length:design.boards},(_,i)=>design.base+i));
  rows.forEach((r,i)=>{
    assert.equal(r.turns,horizon(i));assert.equal(r.first,modes[orders[i%6][0]]);
    assert(['SOLVED_INTEGER','STATE_LIMIT'].includes(r.status));
    if(r.status==='SOLVED_INTEGER')assert(r.actions>0&&r.successors>0&&r.states<=design.cap);
    else assert(!r.actions&&!r.successors&&!r.states);
    for(const k of modes){
      const o=r.results[k];assert(Number.isInteger(o.rss)&&o.rss>0&&Number.isFinite(o.ms)&&o.ms>0);
    }
  });
  const stats=(rs,k)=>({meanMs:sum(rs.map(r=>r.results[k].ms))/rs.length,
    p95Ms:p(rs.map(r=>r.results[k].ms),.95),medianRssKiB:p(rs.map(r=>r.results[k].rss),.5),
    p95RssKiB:p(rs.map(r=>r.results[k].rss),.95)});
  const ratio=(rs,a,b)=>p(rs.map(r=>r.results[a].ms/r.results[b].ms),.5);
  const solved=rows.filter(r=>r.status==='SOLVED_INTEGER');
  return {boards:rows.length,solved:solved.length,capped:rows.length-solved.length,
    actionChecks:sum(solved.map(r=>r.actions)),successorChecks:sum(solved.map(r=>r.successors)),
    attempts:Object.fromEntries(modes.map(k=>[k,stats(rows,k)])),
    pairedSolved:[null,9,10].map(turns=>{
      const a=solved.filter(r=>!turns||r.turns===turns);
      return {turns,solved:a.length,structToPacked:ratio(a,'struct','packedHash'),
        packedToFlat:ratio(a,'packedHash','flat'),structToFlat:ratio(a,'struct','flat')};
    })};
}
if(!isMainThread){
  const [binaries,w]=workerData;
  parentPort.postMessage(Array.from({length:design.boards},(_,i)=>i)
    .flatMap(i=>Math.floor(i/6)%design.workers===w?[sample(binaries,i)]:[]));
}else if(process.argv[2]==='--frozen'){
  const f=JSON.parse(readFileSync(new URL('./nine-ten-memo-replication-results.json',import.meta.url)));
  assert.deepEqual(f.design,design);assert.deepEqual(f.summary,summary(f.rows));
  console.log('PASS: frozen parity, paired timing and peak memory');
}else{
  const args=process.argv.slice(2);assert.equal(args.length,modes.length);
  const bins=await Promise.all(Array.from({length:design.workers},(_,w)=>new Promise((res,rej)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[args,w]});
    worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=bins.flat().sort((a,b)=>a.seed-b.seed);
  console.log(JSON.stringify({design,summary:summary(rows)},null,2).slice(0,-2)+',\n  "rows": [\n'+
    rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
