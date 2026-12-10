import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calculateScore} from '../../src/logic/scoring.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {fairRollStream,applyReroll} from './paired-benchmark.mjs';
import {applyScore} from './rollout-screen.mjs';
const D=7776n**12n;

export function stop(card,t,rolls,guide) {
  let dice=rolls[0];
  for(let j=0;j<3;j++) {
    const a=guide({scorecard:card,currentDice:dice,rollsRemaining:2-j,turnsRemaining:t});
    if(a.type==='SCORE_NOW') return {dice,a};
    assert(j<2 && a.type==='REROLL');
    dice=applyReroll(dice,a.held,rolls[j+1]);
  }
}
export function options(card,dice) {
  return CATEGORIES.filter(c=>card[c].includes(null)).map(category=>({
    type:'SCORE_NOW',category,score:calculateScore(category,dice)??0}));
}
export function root(seed,guide) {
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const stream=fairRollStream(seed);
  for(let t=28;t>=15;t--) {
    const {dice,a}=stop(card,t,stream[28-t],guide);
    if(t<=18 && a.smallPoints>0) {
      const acts=options(card,dice).filter(x=>x.score>0);
      if(acts.length>=2) return {t,cards:acts.map(x=>applyScore(card,dice,x)),
        base:acts.findIndex(x=>x.category===a.category)};
    }
    card=applyScore(card,dice,a);
  }
}
function endpoints(card,t,stream,guide) {
  for(;t>=5;t--) {
    const {dice,a}=stop(card,t,stream[28-t],guide);
    if(t===5) {
      const acts=options(card,dice);
      return {cards:acts.map(x=>applyScore(card,dice,x)),base:acts.findIndex(x=>x.category===a.category)};
    }
    card=applyScore(card,dice,a);
  }
}
export function panel(binary,r,seed,count,guide) {
  const cards=[],index=new Map(),queries=[];
  function id(card) {
    const k=JSON.stringify(card);
    if(!index.has(k)){index.set(k,cards.length);cards.push(card);}
    return index.get(k);
  }
  for(let j=0;j<count;j++) {
    const stream=fairRollStream(seed+j);
    queries.push(r.cards.map(card=>{
      const e=endpoints(card,r.t-1,stream,guide);
      return {ids:e.cards.map(id),base:e.base};
    }));
  }
  const q=boundaryBatchValues(binary,cards,4);
  assert.equal(q.denominator,D);
  const sums=r.cards.map(()=>({v1:0n,strong:0n}));
  let upgrades=0;
  for(const row of queries) row.forEach(({ids,base},i)=>{
    const values=ids.map(j=>q.numerators[j]);
    const v=values[base],best=values.reduce((a,b)=>a>b?a:b);
    if(best>v) upgrades++;
    sums[i].v1+=v;sums[i].strong+=best;
  });
  return {sums,upgrades};
}
