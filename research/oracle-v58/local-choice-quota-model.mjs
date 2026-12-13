import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
import {scoreCell} from '../../src/logic/oracle/scoring.js';
import {actionId,applyScore} from './rollout-screen.mjs';
import {predict,trainRidge} from './afterstate-score-model.mjs';

const targets=['choice','fives','sixes'];
const max={choice:30,fives:25,sixes:30};
const panels=JSON.parse(readFileSync(new URL('./local-choice-number-pairs-results.json',import.meta.url)));
export const phase=t=>t>=22&&t<=24?0:t>=15&&t<=18?1:-1;
export const gate=.10;
const weights={choice:[0,25,25,25,25,25,91],fives:[125,0,0,0,0,91],sixes:[125,0,0,0,0,0,91]};
const dist=Object.fromEntries(targets.map(c=>{
  const bySlots=[[1n]];
  assert.equal(weights[c].reduce((a,b)=>a+b),216);
  let cur=[1n];
  for(let dice=1;dice<=20;dice++){
    const next=Array(cur.length+weights[c].length-1).fill(0n);
    for(let i=0;i<cur.length;i++)for(let j=0;j<weights[c].length;j++)next[i+j]+=cur[i]*BigInt(weights[c][j]);
    cur=next;
    assert.equal(cur.reduce((a,b)=>a+b),216n**BigInt(dice));
    if(dice%5===0)bySlots.push(cur);
  }
  return [c,bySlots];
}));
export function quota(c,n,d){
  if(d<=0)return 1;
  if(d>max[c]*n)return 0;
  return Number(dist[c][n].slice(d).reduce((a,b)=>a+b,0n))/Number(216n**BigInt(5*n));
}
assert.equal(quota('fives',1,25),Number(91n**5n)/Number(216n**5n));
assert.equal(quota('choice',1,30),quota('sixes',1,30));
assert.equal(quota('sixes',2,61),0);
assert.equal(quota('sixes',0,0),1);
function options(p,a){
  if(a.smallPoints<=0||!targets.includes(a.category)||!p.scorecard.choice.includes(null))return null;
  const opts=targets.filter(c=>p.scorecard[c].includes(null)).map(category=>({
    type:'SCORE_NOW',category,smallPoints:scoreCell(category,p.currentDice),
    value:bpivScoreNow(category,p.currentDice,p.scorecard,p.turnsRemaining).bpiv}));
  const cs=opts.find(o=>o.category==='choice');
  const ns=opts.filter(o=>o.category!=='choice'&&o.smallPoints>0)
    .sort((a,b)=>b.value-a.value||CATEGORIES.indexOf(a.category)-CATEGORIES.indexOf(b.category))[0];
  if(!ns||cs.smallPoints<=0)return null;
  const base=[cs,ns].findIndex(x=>actionId(a)===actionId(x));
  if(base<0)return null;
  return {base,choices:[cs,ns]};
}
const sum=xs=>xs.reduce((a,b)=>a+(b??0),0);
function feat(p,b,a,base,add){
  const before=applyScore(p.scorecard,p.currentDice,b),after=applyScore(p.scorecard,p.currentDice,a);
  const x=[base===0?-1:1,(a.smallPoints-b.smallPoints)/10,a.value-b.value];
  if(add)for(const c of targets){
    const val=card=>quota(c,card[c].filter(v=>v===null).length,BIG_POINT_RULES[c].threshold-sum(card[c]));
    x.push(val(after)-val(before));
  }
  return x;
}
const fitted=[false,true].map(add=>[0,1].map(h=>trainRidge(panels.rows.filter(x=>x.h===h).map(row=>{
  const {p,base,actions}=row,b=actions[base].split(':'),a={type:'SCORE_NOW',category:b[1],smallPoints:+b[2]};
  const f=options(p,a);
  assert.deepEqual(f.choices.map(actionId),actions);
  assert.equal(f.base,base);
  return {x:feat(p,...[f.choices[base],f.choices[1-base]],base,add),y:row.holdout.mean,w:1};
}),.20)));
export function choose(p,a,model){
  const h=phase(p.turnsRemaining);
  assert(h>=0&&[0,1].includes(model));
  const f=options(p,a);
  if(!f)return a;
  const {choices,base}=f;
  return predict(fitted[model][h],feat(p,choices[base],choices[1-base],base,model===1))>=gate?choices[1-base]:a;
}
