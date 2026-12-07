import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { evaluate } from './action-bellman.mjs';
import { boundaryBatchValues } from './boundary-batch-values.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { applyReroll, fairRollStream } from './paired-benchmark.mjs';
import { actionId, suffixBoundary } from './rollout-screen.mjs';

const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const design={freshSeed:299000000,fixtureStride:10000,pathsPerStratum:16,faces:6,
  fixedFixtures:[295000000,295000011],confirmMinBP:0.05,
  stratification:'Two positional innovations on first reroll; prioritize positions released in both arms. Enumerate 36 equally weighted ordered face pairs, with fresh independent continuation streams within strata.',
  comparison:'Force one hold, V1 until exact four or seven using identical sampled paths; compare endpoint difference within each pair. Fixed-position diagnostics, not opening-policy validation.'};
const mean=a=>a.reduce((s,n)=>s+n,0)/a.length;
function coordinates(p,arms){
  const n=arms.map(a=>{
    const replaced=applyReroll(p.currentDice,a.held,[7,7,7,7,7]);
    return replaced.flatMap((x,i)=>x===7?[i]:[]);
  });
  const shared=n[0].filter(x=>n[1].includes(x));
  const result=[...new Set([...shared,...n[0],...n[1]])].slice(0,2);
  assert.equal(result.length,2);
  return result;
}
function audit(binary,fixture,index,strata){
  const p=fixture.position, {guide}=cachedV1Guide();
  assert.equal(p.turnsRemaining,28);
  assert.equal(p.rollsRemaining,2);
  assert.equal(actionId(guide(p)),fixture.baseline);
  const a=evaluate({...p,lookahead:1}).actions;
  const arms=[fixture.baseline,fixture.screen.id].map(id=>a.find(x=>x.id===id));
  assert(arms.every(x=>x?.type==='REROLL'));
  const axes=coordinates(p,arms);
  const cache={4:new Map(),7:new Map()};
  function id(t,card){
    const c=cache[t],k=JSON.stringify(card);
    if(!c.has(k))c.set(k,{index:c.size,card});
    return c.get(k).index;
  }
  const descriptors=[];
  for(const s of strata)for(let k=0;k<design.pathsPerStratum;k++){
    const stream=fairRollStream(design.freshSeed+index*design.fixtureStride+s*design.pathsPerStratum+k);
    const faces=[1+Math.floor(s/design.faces),1+s%design.faces];
    axes.forEach((v,j)=>stream[0][1][v]=faces[j]);
    const pairs=arms.map(forced=>{
      const c7=suffixBoundary(p,forced,stream,7,guide);
      const boundary={turnsRemaining:7,rollsRemaining:2,scorecard:c7,currentDice:stream[21][0]};
      const c4=suffixBoundary(boundary,guide(boundary),stream,4,guide);
      if(k===0)assert.deepEqual(c4,suffixBoundary(p,forced,stream,4,guide));
      return {4:id(4,c4),7:id(7,c7)};
    });
    descriptors.push({stratum:s,pairs});
  }
  const values=Object.fromEntries([4,7].map(t=>[t,boundaryBatchValues(binary,[...cache[t].values()].map(x=>x.card),t)]));
  const rows=descriptors.map(({stratum,pairs})=>{
    const delta=t=>{const {numerators:n,denominator:d}=values[t];return Number(n[pairs[1][t]]-n[pairs[0][t]])/Number(d);};
    return {stratum,d4:delta(4),d7:delta(7)};
  });
  return {seed:fixture.seed,index,axes,counts:Object.fromEntries([4,7].map(t=>[t,cache[t].size])),rows};
}
function stats(groups,map){
  const H=groups.length, n=design.pathsPerStratum;
  assert.equal(H,design.faces**2);
  const means=groups.map(g=>mean(g.map(map)));
  const estimate=mean(means);
  const variances=groups.map((g,i)=>g.reduce((s,x)=>s+(map(x)-means[i])**2,0)/(n-1));
  const se=Math.sqrt(variances.reduce((a,b)=>a+b,0)/n)/H;
  return {estimate,standardError:se,approx95:[estimate-1.96*se,estimate+1.96*se]};
}
if(isMainThread){
  const binary=process.argv[2]; assert(binary);
  const previous=file('early-exact-boundary-screen');
  assert(previous.design.confirmSeed+36*previous.design.rolloutStride<design.freshSeed);
  const fixed=previous.rows.filter(x=>x.nominated);
  assert.deepEqual(fixed.map(x=>x.seed),design.fixedFixtures);
  const strata=Array.from({length:design.faces**2},(_,s)=>s);
  const results=await Promise.all(fixed.flatMap((fixture,index)=>Array.from({length:4},(_,j)=>
    new Promise((resolve,reject)=>{
      const w=new Worker(new URL(import.meta.url),{workerData:{binary,fixture,index,strata:strata.filter(s=>s%4===j)}});
      w.once('message',resolve); w.once('error',reject);
      w.once('exit',code=>{if(code!==0)reject(new Error('worker exit '+code));});
    }))));
  const rows=fixed.map((f,i)=>{
    const chunks=results.filter(x=>x.index===i);
    for(const c of chunks)assert.deepEqual(c.axes,chunks[0].axes);
    const groups=strata.map(j=>chunks.flatMap(c=>c.rows.filter(r=>r.stratum===j)));
    assert(groups.every(x=>x.length===design.pathsPerStratum));
    const four=stats(groups,r=>r.d4),seven=stats(groups,r=>r.d7),endpointDifference=stats(groups,r=>r.d7-r.d4);
    return {seed:f.seed,dice:f.position.currentDice,baseline:f.baseline,challenger:f.screen.id,
      axes:chunks[0].axes, paths:strata.length*design.pathsPerStratum,
      exactEvaluations:Object.fromEntries([4,7].map(t=>[t,chunks.reduce((s,x)=>s+x.counts[t],0)])),
      four,seven,endpointDifference,
      positiveUnderFixedContinuation:seven.estimate>=design.confirmMinBP&&seven.approx95[0]>0,
      stratumMeans:groups.map(g=>[mean(g.map(r=>r.d4)),mean(g.map(r=>r.d7))])};
  });
  console.log(JSON.stringify({design,rows},null,2));
}else{
  const {binary,fixture,index,strata}=workerData;
  const r=audit(binary,fixture,index,strata);
  console.error('completed',r.seed,strata[0],JSON.stringify(r.counts));
  parentPort.postMessage(r);
}
