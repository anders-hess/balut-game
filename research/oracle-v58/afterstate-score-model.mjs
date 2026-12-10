import assert from 'node:assert/strict';
import { CATEGORIES,BIG_POINT_RULES } from '../../src/logic/gameConstants.js';
import { calcTotals } from '../../src/logic/scoring.js';

const MAX=[20,25,30,20,28,30,50];
export function features(card){
  const t=calcTotals(card);
  const x=[t.totalBig,t.totalSmall/100,...[300,350,400,450,500].flatMap(b=>{
    const d=Math.max(0,b-t.totalSmall);
    return [Number(!d),Math.exp(-d/45),Math.exp(-d/110)];
  })];
  for(const [i,c] of CATEGORIES.entries()){
    const n=card[c].filter(v=>v===null).length,positive=card[c].filter(v=>v>0).length,
      filled=4-n,s=t.categoryTotals[c],rule=BIG_POINT_RULES[c];
    x.push(n/4,Number(n===0),n*n/16,positive/4,s/100,n*s/400);
    if(rule.type==='sum'){
      const d=Math.max(0,rule.threshold-s),ratio=n?d/(n*MAX[i]):d?2:0;
      x.push(Number(d===0),Number(ratio>1),Math.exp(-ratio*3),Math.exp(-d/25)*n/4);
    }else if(rule.type==='filled')x.push(Number(filled===positive),filled===positive?n/4:0);
  }
  assert(x.every(Number.isFinite));
  return x;
}
export function delta(a,b){return a.map((v,i)=>v-b[i]);}
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
export function predict(model,x){return dot(model,x);}
export function trainRidge(rows,lambda=.08){
  assert(rows.length>0&&lambda>0);
  const n=rows[0].x.length,w=rows.reduce((s,r)=>s+r.w,0);
  const scales=Array.from({length:n},(_,i)=>Math.max(.03,Math.sqrt(rows.reduce((s,r)=>s+r.w*r.x[i]**2,0)/w)));
  const A=Array.from({length:n},(_,i)=>Array.from({length:n+1},(_,j)=>i===j?lambda:0));
  for(const {x,y,w:weight} of rows){
    const z=x.map((v,i)=>v/scales[i]);
    for(let i=0;i<n;i++){
      const a=z[i]*weight/w;
      for(let j=0;j<n;j++)A[i][j]+=a*z[j];
      A[i][n]+=a*y;
    }
  }
  for(let i=0;i<n;i++){
    let p=i;for(let j=i+1;j<n;j++)if(Math.abs(A[j][i])>Math.abs(A[p][i]))p=j;
    [A[i],A[p]]=[A[p],A[i]];
    const d=A[i][i];assert(Math.abs(d)>1e-10);
    for(let k=i;k<=n;k++)A[i][k]/=d;
    for(let j=0;j<n;j++)if(j!==i){
      const f=A[j][i];for(let k=i;k<=n;k++)A[j][k]-=f*A[i][k];
    }
  }
  return A.map((r,i)=>r[n]/scales[i]);
}
