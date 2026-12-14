import assert from 'node:assert/strict';
import {DIST,uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {actionId} from './rollout-screen.mjs';
import {choose} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';

export const gate={penalty:.5,minRiskSaving:.05,minProxyGain:.02};
const D=7776;
const freq=DIST.map(x=>x.map(({values,prob})=>{
  const w=Math.round(D*prob);
  assert(Math.abs(prob-w/D)<1e-14);
  return {values,w};
}));
assert(freq.every(x=>x.reduce((s,v)=>s+v.w,0)===D));
export const band=t=>t>=22&&t<=28?'opening':t>=12&&t<=21?'midgame':null;
export function expanded(p,a){
  const h=band(p.turnsRemaining);
  if(!h||a.type!=='SCORE_NOW')return a;
  const c=choose(p,a,0,h==='opening'?0:1);
  return actionId(c)!==actionId(a)?c:slotOption(p,a,true);
}
export function riskPlan(p,a,guide){
  if(p.rollsRemaining!==2||a.type!=='REROLL'||a.held.length<3||!band(p.turnsRemaining))return null;
  const memo=new Map(), terminal=new Map();
  function zero(dice){
    const key=dice.slice().sort((a,b)=>a-b).join('');
    if(!terminal.has(key)){
      const pp={...p,currentDice:dice,rollsRemaining:0},original=guide(pp),s=expanded(pp,original);
      assert.equal(s.type,'SCORE_NOW');
      assert.equal(s.smallPoints===0,original.smallPoints===0);
      terminal.set(key,Number(s.smallPoints===0));
    }
    return terminal.get(key);
  }
  function next(dice){
    // Retain order to reproduce v1's tie breaking among second holds.
    const key=dice.join('');
    if(!memo.has(key)){
      const pp={...p,currentDice:dice,rollsRemaining:1},base=guide(pp);
      let risk;
      if(base.type==='SCORE_NOW'){
        const s=expanded(pp,base);
        assert.equal(s.smallPoints===0,base.smallPoints===0);
        risk=Number(s.smallPoints===0)*D;
      }else risk=freq[5-base.held.length].reduce((s,{values,w})=>s+w*zero([...base.held,...values]),0);
      assert(Number.isSafeInteger(risk)&&risk>=0&&risk<=D);
      memo.set(key,{risk,q:base.bpiv});
    }
    return memo.get(key);
  }
  function evaluate(held){
    let z=0,q=0;
    const remaining=held.slice(), released=[];
    const d=p.currentDice.slice();
    for(let i=0;i<5;i++){
      const index=remaining.indexOf(d[i]);
      if(index<0)released.push(i);else remaining.splice(index,1);
    }
    assert.equal(remaining.length,0);
    const count=6**released.length,w=D/count;
    assert(Number.isSafeInteger(w)&&[6,36].includes(count));
    function enumerate(j){
      if(j===released.length){
        const x=next(d);
        z+=w*x.risk;q+=w*x.q/D;
        return;
      }
      for(let f=1;f<=6;f++){d[released[j]]=f;enumerate(j+1);}
    }
    enumerate(0);
    assert(Number.isSafeInteger(z)&&z>=0&&z<=D**2);
    return {action:{type:'REROLL',held},q,z,risk:z/D**2};
  }
  const base=evaluate(a.held);
  assert(Math.abs(a.bpiv-base.q)<1e-10);
  let picked=base,best=gate.minProxyGain;
  if(base.risk>=gate.minRiskSaving){
    for(const held of uniqueSubsets(p.currentDice)){
      if(held.length<3||held.length===5)continue;
      const x=evaluate(held);
      assert(x.q<=base.q+1e-10);
      const saving=base.risk-x.risk, gain=x.q-base.q+gate.penalty*saving;
      if(saving>=gate.minRiskSaving&&gain>best){picked=x;best=gain;}
    }
  }
  return {base,picked};
}
