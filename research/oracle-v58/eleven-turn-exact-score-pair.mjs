import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { getTargetColumn } from '../../src/logic/scoring.js';
import { ExactBoundaryLimit, tenTurnScorePairValues } from './boundary-batch-values.mjs';
import { reachFirstRoll } from './eight-turn-expectation.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';

const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const adverse=isMainThread?process.argv.includes('--adverse'):workerData[2];
const candidates=f=>adverse?f.pairs.filter(p=>BigInt(p.truth)<0n):f.pairs;
const reference=file('eleven-turn-choice-opportunity').rows.filter(r=>candidates(r).length);
const resultName='eleven-turn-exact-score-pair'+(adverse?'-adverse':'');
const design={cap:250000,workers:7,timeout:85000};
const D=7776n**30n;
function successor(card,id){
  const [,cat,s]=id.split(':'),score=Number(s),target=getTargetColumn(card,cat,score);
  assert(target>=0);
  const row=card[cat].slice();
  assert.equal(row[target],null);
  row[target]=score;
  return {...card,[cat]:row};
}
function pairOf(f){
  // The default is outcome-blind; the adverse diagnostic deliberately selects known losses.
  return [...candidates(f)].sort((a,b)=>(a.from+'|'+a.to).localeCompare(b.from+'|'+b.to))[0];
}
function measure(binary,cards,mode){
  const start=performance.now();
  try{
    const r=tenTurnScorePairValues(binary,cards,{mode,cap:design.cap,timeout:design.timeout});
    assert.equal(r.denominator,D);
    return {status:'EXACT',ms:performance.now()-start,n:r.numerators.map(String)};
  }catch(e){
    if(!(e instanceof ExactBoundaryLimit))throw e;
    return {status:e.reason,ms:performance.now()-start,capped:e.count};
  }
}
function solve(binary,f,i){
  const {guide}=cachedV1Guide(),p=reachFirstRoll(f.seed,guide,11,i%8===0);
  const pair=pairOf(f),cards=[pair.from,pair.to].map(id=>successor(p.scorecard,id)),result={};
  if(i%2)cards.reverse();
  for(const mode of (i%2?['cold','shared']:['shared','cold'])){
    const r=measure(binary,cards,mode);
    if(i%2&&r.n)r.n.reverse();
    if(r.n)assert.equal(String(BigInt(r.n[1])-BigInt(r.n[0])),pair.truth);
    result[mode]=r;
  }
  if(result.shared.n&&result.cold.n)assert.deepEqual(result.shared.n,result.cold.n);
  return {seed:f.seed,from:pair.from,to:pair.to,...result};
}
function summary(rows){
  assert.deepEqual(rows.map(x=>x.seed),reference.map(f=>f.seed));
  const pct=(xs,p)=>[...xs].sort((a,b)=>a-b)[Math.ceil(xs.length*p)-1]??null;
  const measured=rows.map((r,i)=>{
    const gold=pairOf(reference[i]);
    assert.equal(r.from,gold.from);assert.equal(r.to,gold.to);
    for(const mode of ['shared','cold']){
      const x=r[mode];
      if(x.status==='EXACT')assert.equal(String(BigInt(x.n[1])-BigInt(x.n[0])),gold.truth);
      else assert(['STATE_LIMIT','TIME_LIMIT'].includes(x.status));
    }
    if(r.shared.n&&r.cold.n)assert.deepEqual(r.shared.n,r.cold.n);
    return {gold,r};
  });
  const comparable=measured.filter(({r})=>r.shared.n&&r.cold.n);
  const stats=(mode)=>{
    const ok=measured.filter(({r})=>r[mode].n),ts=ok.map(({r})=>r[mode].ms);
    return {solved:ok.length,nonSolved:rows.length-ok.length,keepSixes:ok.filter(({gold})=>BigInt(gold.truth)<=0n).length,
      chooseChoice:ok.filter(({gold})=>BigInt(gold.truth)>0n).length,
      medianMs:pct(ts,.5),p95Ms:pct(ts,.95)};
  };
  return {pairs:rows.length,denominator:String(D),shared:stats('shared'),cold:stats('cold'),
    parity:comparable.length,medianPairedSpeedup:pct(comparable.map(({r})=>r.cold.ms/r.shared.ms),.5)};
}
if(!isMainThread){
  const [binary,worker]=workerData;
  parentPort.postMessage(reference.flatMap((f,i)=>i%design.workers===worker?[solve(binary,f,i)]:[]));
}else if(process.argv.includes('--frozen')){
  const f=file(resultName);assert.deepEqual(f.design,design);
  assert.deepEqual(f.summary,summary(f.rows));console.log('PASS: frozen exact selected-pair parity and abstention');
}else{
  const args=process.argv.slice(2).filter(x=>x!=='--adverse');assert.equal(args.length,1);
  const chunks=await Promise.all(Array.from({length:design.workers},(_,i)=>new Promise((res,rej)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:[args[0],i,adverse]});
    w.once('message',res);w.once('error',rej);w.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const keyed=new Map(chunks.flat().map(r=>[r.seed,r]));
  const rows=reference.map(f=>keyed.get(f.seed));
  console.log(JSON.stringify({design,summary:summary(rows)},null,2).slice(0,-2)+',\n  "rows": [\n'+
    rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
