import assert from 'node:assert/strict';
import {BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
import {applyScore} from './rollout-screen.mjs';

const rows=['fours','fives','sixes'];
const weight={fours:4,fives:5,sixes:6};
const countEmpty=row=>row.filter(x=>x===null).length;
const sum=row=>row.reduce((s,n)=>s+(n??0),0);
const binomial=[[1n]];
for(let n=1;n<=20;n++){
  const prev=binomial.at(-1),v=Array.from({length:n+1},(_,k)=>125n*(prev[k]??0n)+91n*(prev[k-1]??0n));
  assert.equal(v.reduce((a,b)=>a+b,0n),216n**BigInt(n));
  binomial.push(v);
}
export function reach(c,row){
  const n=5*countEmpty(row),needed=Math.ceil((BIG_POINT_RULES[c].threshold-sum(row))/weight[c]);
  if(needed<=0)return 1;
  if(needed>n)return 0;
  return Number(binomial[n].slice(needed).reduce((a,b)=>a+b,0n))/Number(216n**BigInt(n));
}
export function repair(p,a,priced=false){
  if(a.type!=='SCORE_NOW'||!rows.includes(a.category)||a.smallPoints<=0||a.smallPoints>12||countEmpty(p.scorecard[a.category])<2)return a;
  const before=reach(a.category,p.scorecard[a.category]);
  const after=reach(a.category,applyScore(p.scorecard,p.currentDice,a)[a.category]);
  if(before<=after||after>(priced ? .50 : .25))return a;
  const baseline=bpivScoreNow(a.category,p.currentDice,p.scorecard,p.turnsRemaining).breakdown.bonusBigDelta;
  let best=a, margin=.15;
  for(const category of rows){
    if(category===a.category||!p.scorecard[category].includes(null)||(!priced&&reach(category,p.scorecard[category])!==0))continue;
    const {smallPoints,breakdown}=bpivScoreNow(category,p.currentDice,p.scorecard,p.turnsRemaining);
    if(smallPoints!==0)continue;
    const scratched={type:'SCORE_NOW',category,smallPoints};
    const expense=reach(category,p.scorecard[category])-reach(category,applyScore(p.scorecard,p.currentDice,scratched)[category]);
    const approx=2*(before-after-expense)+breakdown.bonusBigDelta-baseline;
    if(approx>margin){best={type:'SCORE_NOW',category,smallPoints};margin=approx;}
  }
  return best;
}
assert.equal(reach('sixes',[48,0,0,null]),Number(91n**5n)/Number(216n**5n));
assert.equal(reach('sixes',[42,0,0,null]),0);
assert.equal(reach('sixes',[48,30,0,null]),1);
assert(reach('sixes',[54,0,0,null])>reach('sixes',[48,0,0,null]));
