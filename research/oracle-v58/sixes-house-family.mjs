import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread,parentPort,workerData,Worker } from 'node:worker_threads';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { applyReroll,fairRollStream,summarize } from './paired-benchmark.mjs';
import { actionId,applyScore } from './rollout-screen.mjs';
import { estimateSixesHouse } from './sixes-house-holdout.mjs';

const design={
  incidenceSeed:524100000,games:8192,rootPerPair:4,
  pairFaces:[1,2,3,4,5],lowTurns:16,highTurns:22,rollsRemaining:2,
  gate:'V1 banks Full House on a first roll of three sixes and another pair; at least one Sixes slot is free.',
  challenger:'hold:000003',
  pathSeed:524200000,pathStride:256,strata:36,pathsPerStratum:4,tail:7,
  selection:'Earliest four distinct eligible games per pair face, using each game at most once in the test. Incidence recorded on all games.'
};
function face(dice){
  const pair=dice.filter(n=>n!==6);
  return pair.length===2&&pair[0]===pair[1]?pair[0]:null;
}
function collect(){
  const {guide}=cachedV1Guide(512),roots=[];
  let eligibleGames=0;
  const byPair=Object.fromEntries(design.pairFaces.map(i=>[i,{matching:0,bank:0,open:0,tested:0}]));
  for(let i=0;i<design.games;i++){
    const seed=design.incidenceSeed+i,stream=fairRollStream(seed), hits=new Map();
    for(let n=design.highTurns;n>=design.lowTurns;n--){
      const t=28-n,pair=face(stream[t][0]);
      if(pair!==null)hits.set(t,pair);
    }
    if(!hits.size)continue;
    let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
    let any=false,used=false;
    for(let t=0;t<=Array.from(hits).at(-1)[0];t++){
      let dice=stream[t][0];
      for(let j=0;j<3;j++){
        const p={turnsRemaining:28-t,rollsRemaining:2-j,scorecard:card,currentDice:dice};
        const a=guide(p), pair=hits.get(t);
        if(j===0&&pair){
          const group=byPair[pair],baseline='score:fullHouse:'+(18+2*pair);
          group.matching++;
          if(actionId(a)===baseline){
            group.bank++;
            if(card.sixes.includes(null)){
              group.open++;
              any=true;
              if(!used&&group.tested<design.rootPerPair){
                used=true;group.tested++;
                roots.push({seed,pair,baseline,index:roots.length,position:p});
              }
            }
          }
        }
        if(a.type==='SCORE_NOW'){card=applyScore(card,dice,a);break;}
        dice=applyReroll(dice,a.held,stream[t][j+1]);
      }
    }
    eligibleGames+=Number(any);
  }
  assert(Object.values(byPair).every(r=>r.tested===design.rootPerPair));
  assert.equal(new Set(roots.map(x=>x.seed)).size,roots.length);
  return {incidence:{eligibleGames,byPair},roots};
}
function statistics(rows,incidence){
  const groups=Object.fromEntries(design.pairFaces.map(pair=>{
    const d=rows.filter(x=>x.pair===pair);
    return [pair,{n:d.length,...summarize(d.map(x=>x.mean)),positive:d.filter(x=>x.mean>0).length,
      exactValues:d.reduce((s,x)=>s+x.exactValues,0)}];
  }));
  function aggregate(faces){
    const norm=faces.reduce((s,f)=>s+incidence.byPair[f].open,0);
    const weights=faces.map(f=>incidence.byPair[f].open/norm);
    const mean=faces.reduce((s,f,i)=>s+weights[i]*groups[f].mean,0);
    const variance=faces.reduce((s,f,i)=>{
      const r=rows.filter(x=>x.pair===f), avg=groups[f].mean;
      return s+weights[i]**2*r.reduce((v,x)=>v+(x.mean-avg)**2,0)/((r.length-1)*r.length);
    },0);
    const se=Math.sqrt(variance);
    return {mean,approx95:[mean-1.96*se,mean+1.96*se],estimatedBPPerV1Game:mean*norm/design.games};
  }
  return {groups,all:aggregate(design.pairFaces),noTwos:aggregate([1,3,4,5]),
    exactValues:rows.reduce((s,x)=>s+x.exactValues,0),
    paths:rows.length*design.pathsPerStratum*design.strata};
}
if(isMainThread){
  const {incidence,roots}=collect(),mode=process.argv[2];
  if(mode==='--incidence')console.log(JSON.stringify({design,incidence,roots},null,2));
  else if(mode==='--frozen'){
    const a=JSON.parse(readFileSync(new URL('./sixes-house-family-results.json',import.meta.url)));
    assert.deepEqual(a.design,design);
    assert.deepEqual(a.incidence,incidence);
    assert.deepEqual(a.rows.map(({seed,pair,baseline,index,position})=>({seed,pair,baseline,index,position})),roots);
    assert.deepEqual(a.summary,statistics(a.rows,incidence));
    console.log('PASS: eligibility, frozen roots, incidences and weighted estimates');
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
    console.log(JSON.stringify({design,incidence,summary:statistics(rows,incidence),rows},null,2));
  }
}else{
  const {binary,chunk}=workerData;
  parentPort.postMessage(chunk.map(r=>{
    const v=estimateSixesHouse(binary,r,design);
    console.error('completed',v.seed,v.pair,v.mean,v.approx95);
    return v;
  }));
}
