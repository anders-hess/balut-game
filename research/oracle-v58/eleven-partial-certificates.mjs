import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BIG_POINT_RULES,CATEGORIES} from '../../src/logic/gameConstants.js';
import {calcTotals,calcBonus} from '../../src/logic/scoring.js';
import {applyScore} from './rollout-screen.mjs';
import {prefix} from './five-turn-scoring-prefix.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {dedicatedScoreMass,evaluateFeasibleSchedule,FOCUS_TURN_DENOMINATOR as T,optimisticTurnScoreMass} from './action-bellman.mjs';

const N=10,D=T**BigInt(N);
const catMass=Object.fromEntries(CATEGORIES.map(c=>[c,optimisticTurnScoreMass([c])]));
const support=m=>m.flatMap((w,v)=>w>0n?[[v,w]]:[]);
function topSumMass(prob,n,k){
  if(k===0)return [T**BigInt(n)];
  let states=new Map([['',1n]]);
  const toString=a=>a.join(',');
  for(let turn=0;turn<n;turn++){
    const layer=new Map();
    for(const [key,mass] of states){
      const scores=key?key.split(',').map(Number):[];
      for(const [v,w] of prob){
        const index=toString([...scores,v].sort((a,b)=>b-a).slice(0,k));
        layer.set(index,(layer.get(index)??0n)+mass*w);
      }
    }
    states=layer;
  }
  const largest=prob.at(-1)[0],out=Array(largest*k+1).fill(0n);
  for(const [key,mass] of states)out[key.split(',').map(Number).reduce((a,b)=>a+b,0)]+=mass;
  assert.equal(out.reduce((a,b)=>a+b,0n),T**BigInt(n));
  return out;
}
function convolvePow(prob,n){
  let dist=[1n],max=prob.at(-1)[0];
  for(let i=0;i<n;i++){
    const next=Array(dist.length+max).fill(0n);
    for(let j=0;j<dist.length;j++) if(dist[j]) for(const [v,w] of prob)next[v+j]+=dist[j]*w;
    dist=next;
  }
  assert.equal(dist.reduce((a,b)=>a+b,0n),T**BigInt(n));
  return dist;
}
const slotCache=new Map(),bonusCache=new Map();
function intervals(card){
  const maxCard={},minCard={},openCats=[];
  for(const c of CATEGORIES){
    const row=card[c],m=catMass[c].findLastIndex(x=>x>0n);
    maxCard[c]=row.map(v=>v??m);
    minCard[c]=row.map(v=>v??0);
    if(row.includes(null))openCats.push(c);
  }
  const max=calcTotals(maxCard),maxBP=BigInt(max.totalBig)*D;
  let upper=0n;
  for(const c of CATEGORIES){
    const row=card[c],k=row.filter(v=>v===null).length,p=row.filter(v=>v>0).length,
      s=row.reduce((acc,v)=>acc+(v??0),0),rule=BIG_POINT_RULES[c];
    if(k===0){upper+=BigInt(calcTotals(card).categoryBigPoints[c])*D;continue;}
    const id=c+':'+k;
    if(!slotCache.has(id)){
      const positive=catMass[c].slice(1).reduce((a,b)=>a+b,0n);
      slotCache.set(id,topSumMass(rule.type==='sum'?support(catMass[c]):support([T-positive,positive]),N,k));
    }
    const mass=slotCache.get(id);
    if(rule.type==='sum')upper+=BigInt(rule.points)*mass.slice(Math.max(0,rule.threshold-s)).reduce((a,b)=>a+b,0n);
    else if(rule.type==='filled'&&!row.includes(0))upper+=BigInt(rule.points)*mass[k];
    else if(rule.type==='perBalut')upper+=BigInt(rule.points)*(BigInt(p)*D+mass.reduce((acc,w,num)=>acc+w*BigInt(num),0n));
  }
  const key=openCats.join(',');
  if(!bonusCache.has(key))bonusCache.set(key,convolvePow(support(optimisticTurnScoreMass(openCats)),N));
  const small=calcTotals(card).totalSmall;
  upper+=bonusCache.get(key).reduce((acc,w,v)=>acc+w*BigInt(calcBonus(Math.min(max.totalSmall,small+v))),0n);
  const low=BigInt(calcTotals(minCard).totalBig)*D;
  assert(low<=upper&&upper<=maxBP);
  return {low,upper,maxBP};
}
function getRows(file){
  return readFileSync(new URL(file,import.meta.url),'utf8').trimEnd().split('\n').map(JSON.parse);
}
function pick(lo,hi,v1){
  assert(lo.length===hi.length&&lo.length>0&&lo.every((x,j)=>x<=hi[j]));
  const cert=lo.flatMap((x,j)=>hi.every((y,k)=>j===k||x>=y)?[j]:[]);
  if(cert.includes(v1))return v1;
  return cert[0]??null;
}
assert.equal(pick([2n,2n],[2n,2n],1),1);
assert.equal(pick([2n,3n,1n],[2n,4n,3n],0),1);
assert.equal(pick([2n,3n,1n],[2n,4n,4n],0),null);
for(const c of CATEGORIES){
  const legal=dedicatedScoreMass(c),envelope=catMass[c];
  for(let v=0;v<=envelope.length;v++)
    assert(legal.slice(v).reduce((a,b)=>a+b,0n)<=envelope.slice(v).reduce((a,b)=>a+b,0n));
}
const scratched=Object.fromEntries(CATEGORIES.map((c,i)=>[c,i<3?[0,0,null,null]:[0,0,0,null]]));
const alive={...scratched,straight:[15,15,15,null]};
const closed={...alive,straight:[15,15,15,15],choice:[0,0,null,null]};
assert.equal(calcTotals(scratched).categoryBigPoints.straight,0);
assert.equal(calcTotals(closed).categoryBigPoints.straight,4);
assert(intervals(scratched).upper<intervals(alive).upper);
assert(intervals(closed).low>=4n*D-2n*D);
const cold=getRows('./exact-category-eleven-budget-250k.jsonl');
const warm=getRows('./exact-category-eleven-shared-results.jsonl');
assert.equal(cold.length,48);assert.equal(warm.length,48);
for(let i=0;i<48;i++){
  const c=cold[i],w=warm[i],seed=4258881000+i,{guide}=cachedV1Guide(256);
  const {p,a}=prefix(seed,guide,11);
  assert.equal(c.seed,seed);assert.equal(w.seed,seed);
  assert.deepEqual(p.currentDice,c.dice);
  assert.equal(a.category,c.open[c.v1]);
  const feasible=evaluateFeasibleSchedule({...p,rollsRemaining:0,adaptiveTurns:1});
  assert.equal(feasible.denominator,D);
  const bounds=c.open.map((cat,j)=>{
    const {low,upper,maxBP}=intervals(applyScore(p.scorecard,p.currentDice,{type:'SCORE_NOW',category:cat,score:c.scores[j]}));
    const exact=w.values[j].n??null,alternate=c.values[j].n??null;
    const floor=feasible.actions.find(x=>x.category===cat&&x.score===c.scores[j]).lower;
    assert(low<=floor&&floor<=upper);
    for(const n of [exact,alternate]) if(n!==null)assert(floor<=BigInt(n)&&BigInt(n)<=upper,
      JSON.stringify({seed,cat,n,floor:String(floor),upper:String(upper)}));
    return {floor,upper,maxBP,exact:exact===null?null:BigInt(exact)};
  });
  const bases=bounds.map(({floor,exact})=>exact??floor);
  const choice=pick(bases,bounds.map(({upper,exact})=>exact??upper),c.v1);
  const simple=pick(bases,bounds.map(({maxBP,exact})=>exact??maxBP),c.v1);
  const v1=bounds[c.v1];
  let pair=null;
  if(v1.exact!==null) for(let j=0;j<bounds.length;j++){
    if(bounds[j].exact!==null&&bounds[j].exact>(pair===null?v1.exact:bounds[pair].exact))pair=j;
  }
  assert(!w.full||choice===w.best||bounds[choice].exact===bounds[w.best].exact);
  console.log(JSON.stringify({seed,v1:c.v1,choice,simple,pair,full:w.full,options:c.open,
    bounds:bounds.map(b=>Object.fromEntries(Object.entries(b).map(([k,v])=>[k,v===null?null:String(v)])))}));
}
