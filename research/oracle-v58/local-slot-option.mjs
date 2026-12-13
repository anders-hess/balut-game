import assert from 'node:assert/strict';
import {BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
import {applyScore} from './rollout-screen.mjs';
import {reach} from './local-repair-probability.mjs';

const rows=['fours','fives','sixes'],faces={fours:4,fives:5,sixes:6};
const slots=row=>row.filter(v=>v===null).length;
const N=216n**5n, weights=[1n,5n,10n,10n,5n,1n].map((c,k)=>c*91n**BigInt(k)*125n**BigInt(5-k));
const max=(a,b)=>a>b?a:b;
assert.equal(weights.reduce((a,b)=>a+b,0n),N);
const exact=Array.from({length:7},(_,h)=>Array.from({length:5},(_,k)=>Array.from({length:21},(_,g)=>{
  if(g===0)return N**BigInt(h);
  if(h===0||k===0||g>5*k)return 0n;
  return null;
})));
for(let h=1;h<=6;h++)for(let k=1;k<=4;k++)for(let g=1;g<=5*k;g++){
  const skip=exact[h-1][k][g];
  exact[h][k][g]=weights.reduce((s,w,n)=>s+w*max(skip,exact[h-1][k-1][Math.max(0,g-n)]),0n);
}
export function reachOption(c,row,h){
  const k=slots(row);
  const g=Math.ceil((BIG_POINT_RULES[c].threshold-row.reduce((s,n)=>s+(n??0),0))/faces[c]);
  if(g<=0)return 1;
  if(g>5*k)return 0;
  return Number(exact[h][k][g])/Number(N**BigInt(h));
}
for(const c of rows)for(let k=0;k<=4;k++)for(let base=0;base<=4;base++){
  const row=Array(4-k).fill(faces[c]*base).concat(Array(k).fill(null));
  assert(Math.abs(reach(c,row)-reachOption(c,row,k))<1e-14);
  assert(reachOption(c,row,k+2)+1e-14>=reach(c,row));
}
assert.equal(exact[2][1][5],N**2n-(N-91n**5n)**2n);
assert.equal(exact[1][2][6],0n);

export function slotOption(p,a,flexible){
  if(a.type!=='SCORE_NOW'||a.smallPoints<=0||!rows.includes(a.category))return a;
  const opts=rows.filter(c=>p.scorecard[c].includes(null)).map(category=>{
    const v=bpivScoreNow(category,p.currentDice,p.scorecard,p.turnsRemaining);
    const b={type:'SCORE_NOW',category,smallPoints:v.smallPoints};
    const row=p.scorecard[category],next=applyScore(p.scorecard,p.currentDice,b)[category],h=slots(row)+2;
    const gain=flexible?reachOption(category,next,h)-reachOption(category,row,h):reach(category,next)-reach(category,row);
    return {b,v,q:2*gain+v.breakdown.bonusBigDelta};
  }).filter(x=>x.b.smallPoints>0);
  const ref=opts.find(o=>o.b.category===a.category);
  assert(ref&&ref.b.smallPoints===a.smallPoints);
  let winner=a, margin=.10;
  for(const x of opts){
    if(x.b.category===a.category||ref.v.bpiv-x.v.bpiv>.15)continue;
    if(x.q-ref.q>margin){winner=x.b;margin=x.q-ref.q;}
  }
  return winner;
}
