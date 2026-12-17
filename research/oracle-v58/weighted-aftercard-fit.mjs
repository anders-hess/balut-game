import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applyScore} from './rollout-screen.mjs';
import {cardFeatures} from './paired-card-value.mjs';
import {delta,predict,trainRidge} from './afterstate-score-model.mjs';
import {summarize} from './paired-benchmark.mjs';

const read=f=>JSON.parse(readFileSync(f,'utf8'));
const getCard=(r,a)=>applyScore(r.p.scorecard,r.p.currentDice,a);
const asRow=(r,alt,paths)=> {
  const after=r.aftercards??[getCard(r,r.base),getCard(r,alt)];
  const y=summarize(paths).mean;
  const se2=paths.reduce((sum,v)=>sum+(v-y)**2,0)/(paths.length*(paths.length-1));
  const bpiv=alt.bpiv-r.base.bpiv;
  const prior=bpiv+((r.base.category==='sixes'&&alt.category==='choice'&&alt.smallPoints>0)?.15:0);
  return {seed:r.seed, key:JSON.stringify(r.p.scorecard), phase:r.phase, y, se2, bpiv, prior,
    x:delta(cardFeatures(after[1]),cardFeatures(after[0])), frozen:r.frozenChoice??(r.frozenAlt?alt.category:r.base.category),
    base:r.base.category,alt:alt.category,dice:r.p.currentDice};
};
const candidateTrain=[
  ...read('paired-card-value-train.json').map(r=>asRow(r,r.other,r.values)),
  ...read('aftercard-reference-results.json').roots.map(r=>asRow(r,r.alt,r.first.differences)),
];
const fresh=read(process.argv[2]).roots.map(r=>asRow(r,r.alt,r.control.differences));
assert(fresh.every(r=>!candidateTrain.some(t=>t.seed===r.seed)));
// Exclude repeated board states using keys only, never control outcomes.
const testKeys=new Set(fresh.map(r=>r.key));
const train=candidateTrain.filter(t=>!testKeys.has(t.key));
const cfg={ridge:.25,varianceFloor:.04,minWeight:.5,maxWeight:2,scale:.1,gate:.05};
const weight=r=>Math.max(cfg.minWeight,Math.min(cfg.maxWeight,cfg.scale/(cfg.varianceFloor+r.se2)));
function fit(rows,weighted){
  const n=rows.length, total=rows.reduce((s,r)=>s+(weighted?weight(r):1),0);
  return trainRidge(rows.map(r=>({x:r.x,y:r.y-r.prior,w:(weighted?weight(r):1)*n/total})),cfg.ridge);
}
const groups=[...new Set(train.map(r=>r.key))];
const arms=['prior','unweighted','weighted'];
const both=rows=>[fit(rows,false),fit(rows,true)];
function evaluate(r,[u,w]){
  const pred={prior:r.prior,unweighted:r.prior+predict(u,r.x),weighted:r.prior+predict(w,r.x),v1:r.bpiv};
  const action={v1:r.base,frozen:r.frozen};
  for(const a of arms) action[a]=pred[a]>cfg.gate?r.alt:r.base;
  return {...r,pred,action};
}
const loo=groups.flatMap(key=>{
  const fitOther=both(train.filter(t=>t.key!==key));
  return train.filter(t=>t.key===key).map(r=>evaluate(r,fitOther));
});
const models=both(train), test=fresh.map(r=>evaluate(r,models));
function table(rows){
  const eligible=rows.filter(r=>[r.base,r.alt].includes(r.frozen));
  const score=(r,a)=>Number(r.action[a]===r.alt)*r.y;
  return Object.fromEntries([...arms,'v1','frozen'].map(a=>[a,{
    rmse:a==='frozen'?null:Math.sqrt(rows.reduce((s,r)=>s+(r.pred[a]-r.y)**2,0)/rows.length),
    alt:rows.filter(r=>r.action[a]===r.alt).length,
    matchedFrozenCount:eligible.length,
    gainVsV1:summarize(rows.map(r=>score(r,a))),
    gainVsFrozen:summarize(eligible.map(r=>score(r,a)-score(r,'frozen'))),
  }]));
}
const omit=({x,key,...r})=>r;
console.log(JSON.stringify({cfg,trainRows:train.length,excludedOverlap:candidateTrain.length-train.length,trainCards:groups.length,
  trainingWeights:[Math.min(...train.map(weight)),Math.max(...train.map(weight))],
  loo:table(loo),fresh:Object.fromEntries(['all','opening','midgame'].map(b=>[b,table(test.filter(r=>b==='all'||r.phase===b))])),
  results:test.map(omit),models}));
