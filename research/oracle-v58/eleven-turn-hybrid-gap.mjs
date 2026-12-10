import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calcTotals } from '../../src/logic/scoring.js';
import { evaluate } from './action-bellman.mjs';
import { boundaryBatchValues } from './boundary-batch-values.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream, summarize } from './paired-benchmark.mjs';
import { reachFirstRoll } from './eight-turn-expectation.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { suffixBoundary } from './rollout-screen.mjs';

const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const reference=file('eleven-turn-cheap-calibration').rows;
const direct=file('eleven-turn-paired-gap');
const design={tail:4,paths:direct.design.combined,workers:8,cap:100000,rolloutSeed:direct.design.seedBase,stride:direct.design.stride};
const mean=a=>a.reduce((s,n)=>s+n,0)/a.length;
const pct=(xs,p)=>[...xs].sort((a,b)=>a-b)[Math.ceil(xs.length*p)-1];
const kind=id=>id.startsWith('hold:')?'hold':id.endsWith(':0')?'scratch':'score';
const keys=['hold','score','scratch'];
const D=7776n**BigInt(3*design.tail);
function key(card){
  // Identical to the batch solver's public scorecard fields. Other
  // row order/history is irrelevant only AFTER V1 continuation stops.
  const {categoryTotals,totalSmall}=calcTotals(card);
  return [
    ...CATEGORIES.map(c=>card[c].filter(v=>v===null).length),
    ...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
    ...['straight','fullHouse','balut'].map(c=>card[c].filter(v=>v>0).length),
    totalSmall,
  ].join(',');
}
function processRoot(batch,cold,f,i){
  const {guide}=cachedV1Guide(512),p=reachFirstRoll(f.seed,guide,11,i%8===0);
  const a=evaluate({...p,lookahead:1}).actions,ids=a.map(x=>x.id);
  assert.deepEqual([...ids].sort(),Object.keys(f.truth).sort());
  assert.equal(direct.rows[i].seed,f.seed);
  const start=performance.now();
  const boards=new Map();
  const idsForActions=a.map(()=>[]);
  for(let j=0;j<design.paths;j++){
    const stream=fairRollStream(design.rolloutSeed+i*design.stride+j);
    a.forEach((action,k)=>{
      const card=suffixBoundary(p,action,stream,design.tail,guide);
      const fingerprint=key(card);
      if(!boards.has(fingerprint))boards.set(fingerprint,{card,i:boards.size});
      idsForActions[k].push(boards.get(fingerprint).i);
    });
  }
  const boundaryMs=performance.now()-start;
  const cards=[...boards.values()].map(x=>x.card);
  const q=boundaryBatchValues(batch,cards,design.tail,{mode:'shared',cap:design.cap});
  assert.equal(q.denominator,D);
  const sums=idsForActions.map(js=>js.reduce((s,j)=>s+q.numerators[j],0n));
  const means=sums.map(n=>Number(n)/Number(D*BigInt(design.paths)));
  const base=ids.indexOf(f.v1);
  assert(base>=0);
  const leader=ids.map((id,k)=>({id,n:sums[k]})).sort((a,b)=>a.n===b.n?
    (a.id===f.v1?-1:b.id===f.v1?1:a.id.localeCompare(b.id)):a.n>b.n?-1:1)[0].id;
  const errors=Object.fromEntries(keys.map(k=>[k,[0,0]]));
  const allErrors=ids.map((id,k)=>{
    const absGap=Math.abs((means[k]-means[base])-(f.truth[id]-f.truth[f.v1]));
    errors[kind(id)][0]++;
    errors[kind(id)][1]+=absGap;
    return absGap;
  });
  const elapsedMs=performance.now()-start;
  for(const j of [0,cards.length-1]){
    const r=nativeProbe(cold,{scorecard:cards[j],currentDice:[1,2,3,4,5],rollsRemaining:2,turnsRemaining:design.tail},
      design.cap,12000,{beforeRoll:true});
    assert.equal(r.status,'SOLVED_INTEGER');
    assert.equal(r.turnStart.denominator,D);
    assert.equal(r.turnStart.numerator,q.numerators[j]);
  }
  return {seed:f.seed,leader,error:mean(allErrors),bias:mean(means.map((v,k)=>v-f.truth[ids[k]])),
    errorByKind:errors,distinct:cards.length,coldChecks:2,boundaryMs,elapsedMs};
}
function summary(rows){
  assert.deepEqual(rows.map(r=>r.seed),reference.map(f=>f.seed));
  const base=direct.summary.calibration.find(x=>x.paths===design.paths);
  const changes=rows.map((r,i)=>{
    const f=reference[i];assert(Object.hasOwn(f.regrets,r.leader));
    return f.regrets[f.v1]-f.regrets[r.leader];
  });
  return {actions:direct.summary.actions,positions:rows.length,
    uniqueBoundaries:rows.reduce((n,r)=>n+r.distinct,0),coldChecks:rows.reduce((n,r)=>n+r.coldChecks,0),
    direct:{gapError:base.meanGapErrorAgainstV1,bias:base.meanBias,ms:base.medianMs,leaders:direct.summary.ranks.combined},
    hybrid:{gapError:mean(rows.map(r=>r.error)),bias:mean(rows.map(r=>r.bias)),
      ms:pct(rows.map(r=>r.elapsedMs),.5),p95Ms:pct(rows.map(r=>r.elapsedMs),.95),
      boundaryMs:pct(rows.map(r=>r.boundaryMs),.5),
      optimal:rows.filter((r,i)=>reference[i].regrets[r.leader]===0).length,
      better:changes.filter(x=>x>0).length,worse:changes.filter(x=>x<0).length,
      versusV1:summarize(changes),
      gapByKind:Object.fromEntries(keys.map(k=>{
        const xs=rows.map(r=>r.errorByKind[k]);
        return [k,xs.reduce((s,x)=>s+x[1],0)/xs.reduce((s,x)=>s+x[0],0)];
      }))
    }};
}
if(!isMainThread){
  const [batch,cold,worker]=workerData;
  parentPort.postMessage(reference.flatMap((f,i)=>i%design.workers===worker?[processRoot(batch,cold,f,i)]:[]));
}else if(process.argv[2]==='--frozen'){
  const f=file('eleven-turn-hybrid-gap');
  assert.deepEqual(f.design,design);
  assert.deepEqual(f.summary,summary(f.rows));
  console.log('PASS: frozen exact-four estimates and cold parity accounting');
}else{
  const args=process.argv.slice(2);
  assert.equal(args.length,2);
  const chunks=await Promise.all(Array.from({length:design.workers},(_,i)=>new Promise((res,rej)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:[...args,i]});
    w.once('message',res);w.once('error',rej);w.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const keyed=new Map(chunks.flat().map(r=>[r.seed,r]));
  const rows=reference.map(f=>keyed.get(f.seed));
  console.log(JSON.stringify({design,summary:summary(rows)},null,2).slice(0,-2)+',\n  "rows": [\n'+
    rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
