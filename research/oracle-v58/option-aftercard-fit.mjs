import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applyScore} from './rollout-screen.mjs';
import {cardFeatures} from './paired-card-value.mjs';
import {delta,predict,trainRidge} from './afterstate-score-model.mjs';
import {summarize} from './paired-benchmark.mjs';

// For n dedicated turns the hit count is Binomial(5n, 91/216):
// keep target faces and roll every other die for all three attempts.
// This is an exact probability in that deliberately restricted policy,
// not a probability that the threshold will be hit in actual play.
function quota(n, needed) {
  if (needed <= 0) return 1;
  if (needed > 5*n) return 0;
  let dist=[1];
  for(let i=0;i<5*n;i++){
    const next=Array(dist.length+1).fill(0);
    for(let j=0;j<dist.length;j++){
      next[j]+=dist[j]*(125/216);
      next[j+1]+=dist[j]*(91/216);
    }
    dist=next;
  }
  return dist.slice(needed).reduce((a,b)=>a+b,0);
}
assert(Math.abs(quota(1,5)-(91/216)**5)<1e-14);
assert(quota(0,0)===1 && quota(0,1)===0);
function options(c) {
  const count=k=>c[k].filter(v=>v===null).length;
  const sum=k=>c[k].reduce((a,b)=>a+(b??0),0);
  const n=Object.keys(c).reduce((a,k)=>a+count(k),0);
  return ['fours','fives','sixes'].flatMap((key,i)=>{
    const face=i+4, slots=count(key), needed=(13*face-sum(key))/face;
    const demand=Math.ceil(needed);
    const p=quota(slots,demand), lost=p-quota(Math.max(0,slots-1),demand);
    const pressure=(count('choice')+count('straight')+count('fullHouse'))/Math.max(1,n);
    return [p,lost,lost*pressure];
  });
}
const read=f=>JSON.parse(readFileSync(f,'utf8'));
const getCard=(r,a)=>applyScore(r.p.scorecard,r.p.currentDice,a);
const asRow=(r,alt,paths)=> {
  const after=r.aftercards??[getCard(r,r.base),getCard(r,alt)];
  const y=summarize(paths).mean;
  const se2=paths.reduce((sum,v)=>sum+(v-y)**2,0)/(paths.length*(paths.length-1));
  const bpiv=alt.bpiv-r.base.bpiv;
  const prior=bpiv+((r.base.category==='sixes'&&alt.category==='choice'&&alt.smallPoints>0)?.15:0);
  return {seed:r.seed, key:JSON.stringify(r.p.scorecard), phase:r.phase, y, se2, bpiv, prior,
    x:delta(cardFeatures(after[1]),cardFeatures(after[0])), option:delta(options(after[1]),options(after[0])), frozen:r.frozenChoice??(r.frozenAlt?alt.category:r.base.category),
    base:r.base.category,alt:alt.category,dice:r.p.currentDice};
};
const candidateTrain=[
  ...read('paired-card-value-train.json').map(r=>asRow(r,r.other,r.values)),
  ...read('aftercard-reference-results.json').roots.map(r=>asRow(r,r.alt,r.first.differences)),
  ...read('weighted-aftercard-control-results.json').roots.map(r=>asRow(r,r.alt,r.first.differences)),
];
const fresh=read(process.argv[2]).roots.map(r=>asRow(r,r.alt,r.control.differences));
assert(fresh.every(r=>!candidateTrain.some(t=>t.seed===r.seed)));
// Exclude repeated board states using keys only, never control outcomes.
const testKeys=new Set(fresh.map(r=>r.key));
const train=candidateTrain.filter(t=>!testKeys.has(t.key));
const cfg={ridge:.25,gate:.05,preserveFrozen:true};
function fit(rows,withOption){

  return trainRidge(rows.map(r=>({x:withOption?[...r.x,...r.option]:r.x,y:r.y-r.prior,w:1})),cfg.ridge);
}
const groups=[...new Set(train.map(r=>r.key))];
const arms=['prior','residual','option'];
const both=rows=>[fit(rows,false),fit(rows,true)];
function evaluate(r,[u,w]){
  const pred={prior:r.prior,residual:r.prior+predict(u,r.x),option:r.prior+predict(w,[...r.x,...r.option]),v1:r.bpiv};
  const action={v1:r.base,frozen:r.frozen};
  for(const a of arms) action[a]=r.frozen!==r.base?r.frozen:(pred[a]>cfg.gate?r.alt:r.base);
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
    gainVsV1:summarize(rows.filter(r=>[r.base,r.alt].includes(r.action[a])).map(r=>score(r,a))),
    gainVsFrozen:summarize(eligible.map(r=>score(r,a)-score(r,'frozen'))),
  }]));
}
const omit=({x,key,option,...r})=>r;
console.log(JSON.stringify({cfg,trainRows:train.length,excludedOverlap:candidateTrain.length-train.length,trainCards:groups.length,

  loo:table(loo),fresh:Object.fromEntries(['all','opening','midgame'].map(b=>[b,table(test.filter(r=>b==='all'||r.phase===b))])),
  results:test.map(omit),models}));
