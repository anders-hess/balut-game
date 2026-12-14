import assert from 'node:assert/strict';
import {BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {DIST, uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {actionId,applyScore} from './rollout-screen.mjs';
import {expanded} from './local-two-roll-zero-risk.mjs';
import {reachOption} from './local-slot-option.mjs';
import {quota} from './local-choice-quota-model.mjs';

const D=216n**5n,choice=[0n,25n,25n,25n,25n,25n,91n];
let pmf=[1n];
for(let i=0;i<5;i++){
  const n=Array(pmf.length+6).fill(0n);
  pmf.forEach((v,j)=>choice.forEach((w,k)=>{n[j+k]+=v*w;}));
  pmf=n;
}
assert.equal(pmf.reduce((s,n)=>s+n,0n),D);
const Q=Array.from({length:7},(_,h)=>Array.from({length:5},(_,k)=>Array.from({length:101},(_,g)=>g===0?D**BigInt(h):0n)));
for(let h=1;h<=6;h++)for(let k=1;k<=Math.min(h,4);k++)for(let g=1;g<=Math.min(30*k,100);g++){
  const skip=h-1>=k?Q[h-1][k][g]:0n;
  Q[h][k][g]=pmf.reduce((acc,w,s)=>{
    const take=Q[h-1][k-1][Math.max(0,g-s)];
    return acc+w*(take>skip?take:skip);
  },0n);
}
const p=(h,k,g)=>g<=0?1:g>30*k?0:Number(Q[h][k][g])/Number(D**BigInt(h));
for(let k=0;k<=4;k++)for(let g=0;g<=100;g++){
  assert(Math.abs(p(k,k,g)-quota('choice',k,g))<1e-14);
  assert(p(k+2,k,g)+1e-14>=p(k,k,g));
}
assert.equal(Q[2][1][30],D**2n-(D-91n**5n)**2n);

const cats=['fours','fives','sixes','choice'];
export function premiums(card,t){
  const ans=[0,0,0,0];
  for(const c of cats){
    const row=card[c],k=row.filter(v=>v===null).length;
    if(!k)continue;
    const h=Math.min(t,k+2),g=BIG_POINT_RULES[c].threshold-row.reduce((s,x)=>s+(x??0),0);
    assert(h>=k);
    const fixed=c==='choice'?p(k,k,g):reachOption(c,row,k);
    const option=c==='choice'?p(h,k,g):reachOption(c,row,h);
    assert(option+1e-14>=fixed);
    const j=c==='choice'?2:0;
    ans[j]+=2*fixed;ans[j+1]+=2*(option-fixed);
  }
  return ans;
}
const oneTurn=(root,a)=>a.type==='SCORE_NOW'?[{values:root.currentDice,w:36}]:
  DIST[5-a.held.length].map(({values,prob})=>({values:[...a.held,...values],w:Math.round(prob*36)}));
export function moments(root,a,guide){
  const outcomes=oneTurn(root,a);assert.equal(outcomes.reduce((s,x)=>s+x.w,0),36);
  const x=[0,0,0,0],cache=new Map();
  for(const {values,w} of outcomes){
    const state={...root,currentDice:values,rollsRemaining:0},score=expanded(state,guide(state));
    const key=actionId(score);
    if(!cache.has(key))cache.set(key,premiums(applyScore(root.scorecard,values,score),root.turnsRemaining-1));
    cache.get(key).forEach((value,i)=>x[i]+=w*value/36);
  }
  return x;
}
export function contrast(root,base,other,guide){
  const v=moments(root,base,guide), z=moments(root,other,guide);
  return z.map((x,i)=>x-v[i]);
}
export function shortlist(root,guide,base=guide(root)){
  if(root.rollsRemaining!==1||root.turnsRemaining<12||
    (base.type==='REROLL'&&base.held.length<3))return null;
  const all=[guide({...root,rollsRemaining:0}),...uniqueSubsets(root.currentDice)
    .filter(h=>h.length===3||h.length===4).map(held=>({type:'REROLL',held}))];
  const options=all.map(a=>({a,q:oneTurn(root,a).reduce((s,{values,w})=>s+w*guide({...root,currentDice:values,rollsRemaining:0}).bpiv,0)/36}));
  const ref=options.find(x=>actionId(x.a)===actionId(base));
  assert(ref&&Math.abs(ref.q-base.bpiv)<1e-10);
  const others=options.filter(x=>x!==ref&&ref.q-x.q<=.22).sort((a,b)=>b.q-a.q);
  const key=x=>x.a.type==='SCORE_NOW'?0:5-x.a.held.length;
  const keep=[ref,...others.filter((x,i)=>others.findIndex(y=>key(y)===key(x))===i)];
  return keep.length>1&&keep.some(x=>x.a.type==='SCORE_NOW')?keep:null;
}
export function pick(root,base,guide,beta,gate=.04){
  const xs=shortlist(root,guide,base);
  if(!xs)return base;
  const ref=moments(root,xs[0].a,guide);let winner=base,best=gate;
  for(const z of xs.slice(1)){
    const x=moments(root,z.a,guide);
    const gain=z.q-xs[0].q+x.reduce((s,v,i)=>s+(v-ref[i])*beta[i],0);
    if(gain>best){best=gain;winner=z.a;}
  }
  return winner;
}
export function extract(rows,panel){
  const {guide}=cachedV1Guide(512);
  return rows.flatMap(r=>r.actions.slice(1).map(z=>({
    seed:r.seed,phase:r.h,n:r.actions.length-1,old:z.q-r.actions[0].q,
    x:contrast(r.p,r.actions[0].a,z.a,guide),actual:z[panel].mean,
    check:z[panel].approx95,action:actionId(z.a),base:actionId(r.actions[0].a),
  })));
}
