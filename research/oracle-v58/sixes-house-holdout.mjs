import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isMainThread,parentPort,workerData,Worker } from 'node:worker_threads';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { evaluate } from './action-bellman.mjs';
import { boundaryBatchValues } from './boundary-batch-values.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { applyReroll,fairRollStream,summarize } from './paired-benchmark.mjs';
import { actionId,applyScore,suffixBoundary } from './rollout-screen.mjs';

const design={
  incidenceSeed:523100000,games:8192,rootCount:16,
  lowTurns:16,highTurns:22,rollsRemaining:2,dice:[2,2,6,6,6],
  baseline:'score:fullHouse:22',challenger:'hold:000003',
  pathSeed:523200000,pathStride:256,strata:36,pathsPerStratum:4,tail:7,
  selection:'Earliest 16 unique fresh V1 games containing the fixed state and V1 action; first qualifying turn per game.',
  experiment:'Force one move, then play V1 up to exact seven. Stratify by all 36 ordered outcomes on the released pair; no change to strategy.'
};
const same=dice=>dice.filter(n=>n===2).length===2&&dice.filter(n=>n===6).length===3;
function collect(){
  const {guide}=cachedV1Guide(512),roots=[];
  let matchingRolls=0,matchingGames=0,eligibleTurns=0,eligibleGames=0;
  const byHorizon=Object.fromEntries(Array.from({length:7},(_,i)=>[i+design.lowTurns,{matching:0,eligible:0}]));
  for(let i=0;i<design.games;i++){
    const seed=design.incidenceSeed+i,stream=fairRollStream(seed), hits=[];
    for(let n=design.highTurns;n>=design.lowTurns;n--){
      const index=28-n;if(same(stream[index][0]))hits.push(index);
    }
    matchingRolls+=hits.length;
    if(!hits.length)continue;
    matchingGames++;
    let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
    let first=null;
    for(let t=0;t<=hits.at(-1);t++){
      let dice=stream[t][0];
      for(let j=0;j<3;j++){
        const p={turnsRemaining:28-t,rollsRemaining:2-j,scorecard:card,currentDice:dice};
        const a=guide(p);
        if(j===0&&hits.includes(t)){
          const slot=byHorizon[p.turnsRemaining];
          slot.matching++;
          if(actionId(a)===design.baseline){
            slot.eligible++;
            eligibleTurns++;
            first??={seed,position:p};
          }
        }
        if(a.type==='SCORE_NOW'){card=applyScore(card,dice,a);break;}
        dice=applyReroll(dice,a.held,stream[t][j+1]);
      }
    }
    if(first){
      eligibleGames++;
      if(roots.length<design.rootCount)roots.push({...first,index:roots.length});
    }
  }
  assert.equal(roots.length,design.rootCount);
  return {incidence:{matchingRolls,matchingGames,eligibleTurns,eligibleGames,byHorizon},roots};
}
const avg=x=>x.reduce((s,n)=>s+n,0)/x.length;
function perBoard(means,variance,raw,exactValues,design){
  assert.equal(means.length,design.strata);
  const mean=avg(means),se=Math.sqrt(variance.reduce((a,b)=>a+b,0)/design.pathsPerStratum)/design.strata;
  return {mean,standardError:se,approx95:[mean-1.96*se,mean+1.96*se],
    min:Math.min(...raw),max:Math.max(...raw),exactValues,stratumMeans:means};
}
export function estimateSixesHouse(binary,r,designConfig=design){
  const design=designConfig,baseline=r.baseline??design.baseline;
  const p=r.position,{guide}=cachedV1Guide(1024);
  assert.equal(actionId(guide(p)),baseline);
  const a=evaluate({...p,lookahead:1}).actions;
  const arms=[baseline,design.challenger].map(id=>a.find(x=>x.id===id));
  assert(arms[0]?.type==='SCORE_NOW'&&arms[1]?.type==='REROLL');
  const axes=p.currentDice.flatMap((x,i)=>x!==6?[i]:[]);
  assert.equal(axes.length,2);
  assert.deepEqual(applyReroll(p.currentDice,arms[1].held,[7,7,7,7,7]).flatMap((x,i)=>x===7?[i]:[]),axes);
  const cards=new Map(), slots=[];
  const id=card=>{
    const key=JSON.stringify(card);
    if(!cards.has(key))cards.set(key,{card,i:cards.size});
    return cards.get(key).i;
  };
  for(let s=0;s<design.strata;s++){
    const paths=[];
    for(let j=0;j<design.pathsPerStratum;j++){
      const n=s*design.pathsPerStratum+j,stream=fairRollStream(design.pathSeed+r.index*design.pathStride+n);
      const die=[1+Math.floor(s/6),1+s%6];
      axes.forEach((v,i)=>stream[28-p.turnsRemaining][1][v]=die[i]);
      paths.push(arms.map(a=>id(suffixBoundary(p,a,stream,design.tail,guide))));
    }
    slots.push(paths);
  }
  const {numerators,denominator}=boundaryBatchValues(binary,[...cards.values()].map(x=>x.card),design.tail);
  const samples=slots.map(paths=>paths.map(([a,b])=>Number(numerators[b]-numerators[a])/Number(denominator)));
  const means=samples.map(avg);
  const variance=samples.map((x,s)=>x.reduce((sum,y)=>sum+(y-means[s])**2,0)/(x.length-1));
  return {...r,axes,pathSeed:design.pathSeed+r.index*design.pathStride,
    ...perBoard(means,variance,samples.flat(),cards.size,design)};
}
function stats(rows){
  const s=summarize(rows.map(r=>r.mean));
  return {...s,exactValues:rows.reduce((n,x)=>n+x.exactValues,0),
    positive:rows.filter(r=>r.mean>0).length,
    positiveIntervals:rows.filter(r=>r.approx95[0]>0).length,
    negativeIntervals:rows.filter(r=>r.approx95[1]<0).length,
    paths:rows.length*design.strata*design.pathsPerStratum};
}
const entry=process.argv[1]===fileURLToPath(import.meta.url);
if(isMainThread&&entry){
  const {incidence,roots}=collect();
  const mode=process.argv[2];
  if(mode==='--incidence')console.log(JSON.stringify({design,incidence,roots},null,2));
  else if(mode==='--frozen'){
    const a=JSON.parse(readFileSync(new URL('./sixes-house-holdout-results.json',import.meta.url)));
    assert.deepEqual(a.design,design);
    assert.deepEqual(a.incidence,incidence);
    assert.deepEqual(a.rows.map(({seed,position,index})=>({seed,position,index})),roots);
    assert.deepEqual(a.summary,stats(a.rows));
    assert(a.rows.every(r=>r.mean===avg(r.stratumMeans)&&r.stratumMeans.length===36));
    console.log('PASS: fixed eligibility, disjoint roots, strata and aggregate');
  }else{
    assert(mode);assert(design.pathStride>design.strata*design.pathsPerStratum);
    assert(design.incidenceSeed+design.games<design.pathSeed);
    console.error('incidence',JSON.stringify(incidence));
    const jobs=8;
    const rows=(await Promise.all(Array.from({length:jobs},(_,i)=>new Promise((resolve,reject)=>{
      const w=new Worker(new URL(import.meta.url),{workerData:{binary:mode,chunk:roots.filter((_,k)=>k%jobs===i)}});
      w.once('message',resolve);w.once('error',reject);w.once('exit',c=>{if(c)reject(Error('worker '+c));});
    })))).flat().sort((a,b)=>a.index-b.index);
    assert.deepEqual(rows.map(x=>x.seed),roots.map(x=>x.seed));
    assert.equal(new Set(rows.map(x=>x.seed)).size,rows.length);
    console.log(JSON.stringify({design,incidence,summary:stats(rows),rows},null,2));
  }
}else if(entry){
  const {binary,chunk}=workerData;
  parentPort.postMessage(chunk.map(r=>{
    const v=estimateSixesHouse(binary,r);
    console.error('completed',v.seed,v.position.turnsRemaining,v.mean,v.approx95);
    return v;
  }));
}
