import {reservedPairFloor} from './action-bellman.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calculateScore,calcTotals,calcBonus} from '../../src/logic/scoring.js';
import {applyScore} from './rollout-screen.mjs';
import {prefix} from './five-turn-scoring-prefix.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {frozen} from './paired-card-value.mjs';
import {optimalHandNumerator,evaluateFeasibleSchedule,FOCUS_TURN_DENOMINATOR as T} from './action-bellman.mjs';

const memo=new Map(), max=(a,b)=>a>b?a:b;
const straight=CATEGORIES.indexOf('straight'),house=CATEGORIES.indexOf('fullHouse');
function joint(n,i,j){
  if(n===0 || (!i&&!j)) return 0n;
  const key=[n,i,j].join(',');
  if(memo.has(key)) return memo.get(key);
  const skip=joint(n-1,i,j), den=T**BigInt(n-1);
  const s=i?joint(n-1,i-1,j)+(i===1?4n*den:0n):skip;
  const h=j?joint(n-1,i,j-1)+(j===1?3n*den:0n):skip;
  const value=optimalHandNumerator(row=>max(skip,max(row[straight]?s:skip,row[house]?h:skip)));
  memo.set(key,value);
  return value;
}
// Use the rule engine even for categories whose bonus depends on the raw sum.
import {DIST} from '../../src/logic/oracle/probabilities.js';
const maxima=CATEGORIES.map(c=>Math.max(...DIST[5].map(r=>calculateScore(c,r.values)??0)));
// A premium turn ends in either a Balut or a Choice of at least 25.
const choice=CATEGORIES.indexOf('choice'),balut=CATEGORIES.indexOf('balut');
const premium=optimalHandNumerator(row=>BigInt(row[balut]>0 || row[choice]>=25));
const intersect=process.argv.includes('--balut-count');
const balutProbability=optimalHandNumerator(row=>BigInt(row[balut]>0));
const premiumMass=[[1n]],balutMass=[[1n]];
function mass(n,prob=premium,masses=premiumMass){
  while(masses.length<=n){
    const prev=masses.at(-1);
    masses.push(Array.from({length:prev.length+1},(_,k)=>
      (prev[k]??0n)*(T-prob)+(prev[k-1]??0n)*prob));
  }
  return masses[n];
}
function premiumCap(card,n,optimistic){
  const slots=c=>card[c].filter(x=>x===null).length;
  const b=slots('balut'),c=slots('choice');
  const current=calcTotals(card),best=calcTotals(optimistic);
  const otherRaw=best.totalSmall-50*b-30*c;
  const booked=card.choice.reduce((s,x)=>s+(x??0),0);
  return mass(n).reduce((sum,w,k)=>{
    let top=-Infinity;
    for(let successes=0;successes<=Math.min(k,b);successes++){
      const raw=24*c+6*Math.min(c,k-successes);
      top=Math.max(top,2*successes+2*Number(booked+raw>=100)+calcBonus(otherRaw+50*successes+raw));
    }
    return sum+w*BigInt(top+current.categoryBigPoints.balut);
  },0n);
}
function bounds(p){
  const n=p.turnsRemaining-1,den=T**BigInt(n);
  const lower=evaluateFeasibleSchedule({...p,rollsRemaining:0});
  assert.equal(den,lower.denominator);
  return lower.actions.map(a=>{
    const card=applyScore(p.scorecard,p.currentDice,a);
    const missing=c=>card[c].includes(0)?0:card[c].filter(x=>x===null).length;
    const i=missing('straight'),j=missing('fullHouse');
    const optimistic=Object.fromEntries(CATEGORIES.map((c,k)=>[c,card[c].map(x=>x??maxima[k])]));
    const other=BigInt(calcTotals(optimistic).totalBig-(i?4:0)-(j?3:0))*den;
    const independent=other+joint(n,i,j);
    const best=calcTotals(optimistic);
    const priorBlock=best.categoryBigPoints.balut+best.categoryBigPoints.choice+calcBonus(best.totalSmall);
    const oldUpper=independent-BigInt(priorBlock)*den+premiumCap(card,n,optimistic);
    let upper=oldUpper;
    if(intersect){
      const vacancies=card.balut.filter(x=>x===null).length;
      const separate=mass(n,balutProbability,balutMass).reduce((acc,w,k)=>{
        const missed=Math.max(0,vacancies-k);
        const penalty=2*missed+calcBonus(best.totalSmall)-calcBonus(best.totalSmall-50*missed);
        return acc-w*BigInt(penalty);
      },independent);
      if(separate<upper) upper=separate;
    }
    assert(a.lower<=upper&&upper<=independent);
    const floor=process.argv.includes("--adaptive-pair") ? reservedPairFloor(card,a.lower) : a.lower;
    assert(floor<=upper);
    return {cat:a.category,lower:floor,upper,independent};
  });
}
assert.equal(optimalHandNumerator(()=>1n),T);
const fixture=readFileSync(new URL('./exact-category-eight-results.jsonl',import.meta.url),'utf8').trim().split('\n').map(JSON.parse);
const {guide}=cachedV1Guide(512);
let checks=0;
for(const row of fixture){
  const {p}=prefix(row.seed,guide,8);
  for(const a of bounds(p)){
    const q=BigInt(row.q[row.open.indexOf(a.cat)]);
    assert(a.lower<=q&&q<=a.upper); checks++;
  }
}
const synthetic=Object.fromEntries(CATEGORIES.map(c=>[c,[0,0,0,0]]));
synthetic.straight=[15,15,15,null]; synthetic.fullHouse=[0,0,0,null];
const witness=bounds({scorecard:synthetic,turnsRemaining:2,currentDice:[1,2,3,4,5]});
assert(witness.find(a=>a.cat==='straight').lower>witness.find(a=>a.cat==='fullHouse').upper);
const data=[];
for(const [turns,base] of [[24,951227000],[16,951227100]]){
 for(let i=0;i<16;i++){
  const {p,a}=prefix(base+i,pos=>frozen(pos,guide),turns);
  const options=bounds(p),den=T**BigInt(turns-1);
  const winners=options.filter(x=>options.every(y=>x===y||x.lower>=y.upper));
  data.push({seed:base+i,turns,incumbent:a.category,winners:winners.map(x=>x.cat),
    options:options.map(x=>({cat:x.cat,lower:String(x.lower),upper:String(x.upper),independent:String(x.independent)})),den:String(den)});
 }
}
console.log(JSON.stringify({...intersect&&{balutProbability:String(balutProbability)},premium:String(premium),checks,witness:witness.map(x=>[x.cat,String(x.lower),String(x.upper)]),witnessDen:String(T),data}));
