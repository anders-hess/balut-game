import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {calcTotals} from '../../src/logic/scoring.js';
import {applyScore,suffixBoundary} from './rollout-screen.mjs';
import {fairRollStream,applyReroll} from './paired-benchmark.mjs';
import {cardFeatures} from './paired-card-value.mjs';
import {trainRidge,delta,predict} from './afterstate-score-model.mjs';
const sum=v=>v.reduce((a,b)=>a+b,0),maxRaw={fours:20,fives:25,sixes:30,choice:30};
function parts(card){
 const t=calcTotals(card),v=[...CATEGORIES.map(c=>t.categoryBigPoints[c]),t.bonus];
 assert.equal(sum(v),t.totalBig);return v;
}
function design(card){
 const booked=parts(card),x=[1,...cardFeatures(card)];
 const live=CATEGORIES.map((c,i)=>{
  const slots=card[c].filter(v=>v===null).length,rule=BIG_POINT_RULES[c];
  if(rule.type==='sum')return !booked[i]&&sum(card[c])+slots*maxRaw[c]>=rule.threshold;
  if(rule.type==='filled')return slots>0&&!card[c].includes(0);
  return slots>0;
 });
 return {booked,x,live:[...live,true]};
}
function pair(r,a){return [r.base,a].map(q=>design(applyScore(r.p.scorecard,r.p.currentDice,q)));}
function contrasts([a,b]){
 const x=delta(b.x,a.x),offset=delta(b.booked,a.booked);
 return {x,offset,masked:a.live.map((_,k)=>b.x.map((v,i)=>v*Number(b.live[k])-a.x[i]*Number(a.live[k])))};
}
function finish(p,a,stream,play){
 let card=suffixBoundary(p,a,stream,1,play),dice=stream[27][0];
 for(let j=0;j<3;j++){
  const act=play({scorecard:card,currentDice:dice,turnsRemaining:1,rollsRemaining:2-j});
  if(act.type==='SCORE_NOW'){card=applyScore(card,dice,act);assert(Object.values(card).flat().every(x=>x!==null));return parts(card);}
  dice=applyReroll(dice,act.held,stream[27][j+1]);
 }throw Error('unscored final turn');
}
export function fitComponents(play){
 const archive=JSON.parse(readFileSync(new URL('./paired-card-value-train.json',import.meta.url)));
 const training=archive.map((r,i)=>{
  const cards=pair(r,r.other),c=contrasts(cards),y=Array(8).fill(0);
  for(let j=0;j<24;j++){
   const stream=fairRollStream(946801000+128*i+j);
   const v=[r.base,r.other].map((a,k)=>{
    const out=finish(r.p,a,stream,play);
    cards[k].live.forEach((live,h)=>{if(!live)assert.equal(out[h],cards[k].booked[h]);});
    return out;
   });
   delta(v[1],v[0]).forEach((d,h)=>y[h]+=d/24);
  }
  return {...c,y,seed:r.seed};
 });
 const ridge=f=>trainRidge(training.map(r=>({...f(r),w:1})),.25);
 return {direct:ridge(r=>({x:r.x,y:sum(r.y)-sum(r.offset)})),
  byPart:Array.from({length:8},(_,k)=>ridge(r=>({x:r.masked[k],y:r.y[k]-r.offset[k]}))),
  labels:training.map(({seed,y})=>({seed,y}))};
}
export function componentForecast(r,fit){
 const {x,masked,offset}=contrasts(pair(r,r.alt));
 const components=masked.map((v,k)=>offset[k]+predict(fit.byPart[k],v));
 const direct=sum(offset)+predict(fit.direct,x),decomposed=sum(components);
 return {direct,decomposed,components,switches:[direct>.05,decomposed>.05]};
}
