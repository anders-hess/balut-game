import assert from 'node:assert/strict';
import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {DIST,uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {scoreCell} from '../../src/logic/oracle/scoring.js';
import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
import {reachOption} from './local-slot-option.mjs';
import {applyScore} from './rollout-screen.mjs';

export const cfg={v1MaxGap:.15,categoryMinSaving:.12};
const supported=CATEGORIES.filter(c=>c!=='choice');
const D=7776n;
const key=d=>d.slice().sort((a,b)=>a-b).join('');
const freq=DIST.map(table=>table.map(({prob,values})=>{
  const w=Math.round(prob*Number(D));
  assert(Math.abs(prob-w/Number(D))<1e-14);
  return {values,w:BigInt(w)};
}));
assert(freq.every(t=>t.reduce((s,x)=>s+x.w,0n)===D));
const dice=freq[5].map(x=>x.values);
function oneTurn(category){
  let q=new Map(dice.map(d=>[key(d),BigInt(scoreCell(category,d)>0)]));
  for(let n=1;n<=2;n++){
    const hold=new Map();
    q=new Map(dice.map(d=>{
      let value=q.get(key(d))*D;
      for(const h of uniqueSubsets(d)){
        if(h.length===5)continue;
        const k=key(h);
        if(!hold.has(k))hold.set(k,freq[5-h.length].reduce((s,{values,w})=>s+w*q.get(key([...h,...values])),0n));
        if(hold.get(k)>value)value=hold.get(k);
      }
      return [key(d),value];
    }));
  }
  return freq[5].reduce((s,{values,w})=>s+w*q.get(key(values)),0n);
}
const N=D**3n;
const binary=['straight','fullHouse','balut'];
export const targetProb=Object.fromEntries(binary.map(c=>[c,oneTurn(c).toString()]));
assert(BigInt(targetProb.balut)>91n**5n);
const tails=Object.fromEntries(binary.map(c=>{
  const p=BigInt(targetProb[c]),lists=[];
  let row=[1n];
  for(let h=0;h<=6;h++){
    assert.equal(row.reduce((s,q)=>s+q,0n),N**BigInt(h));
    lists.push(Array.from({length:5},(_,k)=>row.slice(k).reduce((s,q)=>s+q,0n)));
    const next=Array(row.length+1).fill(0n);
    row.forEach((v,i)=>{next[i]+=v*(N-p);next[i+1]+=v*p;});
    row=next;
  }
  return [c,lists];
}));
const slots=r=>r.filter(v=>v===null).length;
const pTail=(c,h,k)=>Number(tails[c][h][k])/Number(N**BigInt(h));
export function scratchCost(category,row,t){
  const k=slots(row),h=Math.min(t-1,k+2),rule=BIG_POINT_RULES[category];
  assert(k>0&&k<=4&&h>=0&&supported.includes(category));
  if(category==='balut')return 2*pTail(category,h,k); // E[min(k,X)] − E[min(k−1,X)]
  if(category==='straight'||category==='fullHouse'){
    return row.includes(0)?0:rule.points*pTail(category,h,k);
  }
  const dead=row.slice();
  dead[dead.indexOf(null)]=0;
  return rule.points*(reachOption(category,row,h)-reachOption(category,dead,h));
}
for(const c of binary){
  assert(Number(targetProb[c])>0&&Number(targetProb[c])<Number(N));
  assert.equal(pTail(c,1,1),Number(targetProb[c])/Number(N));
}
assert.equal(scratchCost('straight',[0,15,20,null],22),0);
assert.equal(scratchCost('sixes',[24,30,24,null],18),0);
assert(scratchCost('sixes',[24,24,24,null],18)>0);

export function scratchOption(p,a){
  if(a.type!=='SCORE_NOW'||a.smallPoints!==0||!supported.includes(a.category))return a;
  const ref=scratchCost(a.category,p.scorecard[a.category],p.turnsRemaining);
  const old=bpivScoreNow(a.category,p.currentDice,p.scorecard,p.turnsRemaining).bpiv;
  let best=a,save=cfg.categoryMinSaving;
  for(const category of supported){
    if(category===a.category||!p.scorecard[category].includes(null))continue;
    const v=bpivScoreNow(category,p.currentDice,p.scorecard,p.turnsRemaining);
    if(v.smallPoints!==0||old-v.bpiv>cfg.v1MaxGap)continue;
    const delta=ref-scratchCost(category,p.scorecard[category],p.turnsRemaining);
    if(delta>save){best={type:'SCORE_NOW',category,smallPoints:0};save=delta;}
  }
  if(best!==a)assert.equal(applyScore(p.scorecard,p.currentDice,best)[best.category].includes(0),true);
  return best;
}
