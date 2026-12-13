import assert from 'node:assert/strict';
import {DIST,uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {actionId} from './rollout-screen.mjs';
import {choose,phase} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';

export const screen={credit:.25,margin:.02};
const same=(a,b)=>actionId(a)===actionId(b);
export function fix(p,a){
  if(a.type!=='SCORE_NOW'||phase(p.turnsRemaining)<0)return a;
  const c=choose(p,a,0);
  return same(c,a)?slotOption(p,a,true):c;
}
export function makePlan(p,base,guide){
  const stop=guide({...p,rollsRemaining:0}), memo=new Map();
  function evalOutcome(dice){
    const key=dice.slice().sort((a,b)=>a-b).join('');
    if(!memo.has(key)){
      const pp={...p,currentDice:dice,rollsRemaining:0};
      const a=guide(pp),s=fix(pp,a);
      memo.set(key,[a.bpiv,Number(!same(a,s))]);
    }
    return memo.get(key);
  }
  function evaluate(a){
    const [v,rate]=a.type==='SCORE_NOW'?evalOutcome(p.currentDice):
      DIST[5-a.held.length].reduce(([v,r],{values,prob})=>{
        const [q,w]=evalOutcome([...a.held,...values]);
        return [v+prob*q,r+prob*w];
      },[0,0]);
    assert(rate>=0&&rate<=1+1e-12);
    return {a,v,rate,adj:v+screen.credit*rate};
  }
  const opts=[stop,...uniqueSubsets(p.currentDice).filter(h=>h.length===3||h.length===4).map(held=>({type:'REROLL',held}))];
  const a=evaluate(base), ranked=opts.map(evaluate).sort((a,b)=>b.adj-a.adj),b=ranked[0];
  assert(Math.abs(a.v-base.bpiv)<1e-10);
  assert(ranked.every(b=>b.v<=a.v+1e-10));
  if(!same(a.a,b.a)&&b.adj-a.adj>=screen.margin){
    assert(b.rate>a.rate);
    return {a,b};
  }
  return null;
}
