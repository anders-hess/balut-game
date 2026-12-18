import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {applyScore} from './rollout-screen.mjs';
import {cardFeatures} from './paired-card-value.mjs';
import {delta,predict,trainRidge} from './afterstate-score-model.mjs';
const read=f=>JSON.parse(readFileSync(new URL(f,import.meta.url)));
const max={fours:20,fives:25,sixes:30,choice:30,straight:20,fullHouse:28,balut:50};
function state(card){
 return CATEGORIES.flatMap(c=>{
  const slots=card[c],n=slots.filter(x=>x===null).length,sum=slots.reduce((a,x)=>a+(x??0),0);
  const rule=BIG_POINT_RULES[c],gap=(rule.threshold??0)-sum;
  const slack=rule.type==='sum'?Math.max(-1,Math.min(1,gap/(max[c]*4))):0;
  const alive=rule.type==='sum'?Number(gap>0&&gap<=n*max[c]):Number(!slots.includes(0));
  return [n/4,slack,alive,...slots.map(x=>x===null?-1:x/max[c]).sort((a,b)=>a-b)];
 });
}
function make(r,alt,values){
 const a=[r.base,alt],cards=a.map(q=>applyScore(r.p.scorecard,r.p.currentDice,q));
 return {seed:r.seed,key:JSON.stringify(state(r.p.scorecard)),phase:r.phase,t:r.p.turnsRemaining,
  route:a.map(q=>q.category+':'+Number(q.smallPoints>0)),s:cards.map(state),
  x:delta(cardFeatures(cards[1]),cardFeatures(cards[0])),y:values?.reduce((a,b)=>a+b,0)/values?.length};
}
function nearby(r,train){
 const result=[];
 for(const a of train){
  if(r.key===a.key||r.seed===a.seed||r.phase!==a.phase)continue;
  for(const reverse of [0,1]){
   if(r.route.some((v,j)=>v!==a.route[j^reverse]))continue;
   const d=r.s.reduce((total,v,j)=>total+v.reduce((s,x,k)=>s+Math.abs(x-a.s[j^reverse][k]),0)/v.length,0)/2;
   result.push({seed:a.seed,d:d+Math.abs(r.t-a.t)/28,y:reverse?-a.y:a.y});
  }
 }
 return result.sort((a,b)=>a.d-b.d||a.seed-b.seed);
}
function decision(nn,g){
 const near=nn.filter(a=>a.d<=g.radius).slice(0,g.k);
 const backed=near.length===g.k;
 return {matched:nn.length,nearest:nn[0]?.d??null,supported:backed,neighbors:near,
  take:backed&&near.every(a=>a.y>g.margin)};
}
export function trainLocal(controls,extra=[],fixed=null){
 const holdout=new Set(controls.map(r=>JSON.stringify(state(r.p.scorecard))));
 const train=[],keys=new Set(),seeds=new Set();
 function add(r){if(!holdout.has(r.key)&&!keys.has(r.key)&&!seeds.has(r.seed)){train.push(r);keys.add(r.key);seeds.add(r.seed);}}
 for(const r of read('./paired-card-value-train.json'))add(make(r,r.other,r.values));
 for(const file of ['category-competition-control-results','multiturn-control','bootstrapped-control','component-control']){
  for(const r of read('./'+file+'.json').roots)add(make(r,r.alt,r.control.differences));
 }
 for(const r of extra)add(make(r,r.alt,r.control.differences));
 const candidates=[];
 for(const k of [4,2])for(const radius of [.20,.35])for(const margin of [.10,.02]){
  const g={k,radius,margin};
  const gain=train.reduce((v,r)=>v+(decision(nearby(r,train),g).take?r.y:0),0)/train.length;
  candidates.push({...g,gain});
 }
 const best=candidates.reduce((a,b)=>b.gain>a.gain+1e-12?b:a);
 const linear=trainRidge(train.map(r=>({x:r.x,y:r.y,w:1})),.25);
 return {train,best:fixed??best,candidates,linear};
}
export function localForecast(r,fit){
 const q=make(r,r.alt);assert(fit.train.every(a=>a.key!==q.key&&a.seed!==q.seed));
 const n=decision(nearby(q,fit.train),fit.best),linear=predict(fit.linear,q.x);
 return {...n,linear,switches:[linear>.05,n.take]};
}
