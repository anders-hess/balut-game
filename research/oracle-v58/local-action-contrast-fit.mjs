import fs from 'node:fs';
import assert from 'node:assert/strict';
const [dev,test]=process.argv.slice(2).map(p=>JSON.parse(fs.readFileSync(p,'utf8')));
assert(dev.rows.every(r=>test.rows.every(t=>r.seed!==t.seed)));
assert(dev.cfg.suffixBase+128*dev.rows.length<test.cfg.rootBase);
const size=a=>a.type==='SCORE_NOW'?0:5-a.held.length;
function contrasts(data,panel){
  return data.rows.flatMap(r=>r.actions.slice(1).map(z=>{
    const ref=r.actions[0], old=z.q-ref.q;
    const stop=+(size(z.a)===0)-+(size(ref.a)===0);
    const dice=(size(z.a)-size(ref.a))/2;
    const open=+(r.h===0);
    // Signed action differences; the final term allows simple calibration
    // of the v1 gap rather than forcing a separate directional intercept.
    return {seed:r.seed,h:r.h,old,kind:stop?'stop-hold':'hold-hold',
      x:[stop,dice,open*stop,open*dice,old/.22],y:z[panel].mean};
  }));
}
const train=contrasts(dev,'test'), d=5, alpha=8;
const A=Array.from({length:d},(_,i)=>Array.from({length:d+1},(_,j)=>i===j?alpha:0));
const rootCounts=new Map();
for(const {seed} of train)rootCounts.set(seed,(rootCounts.get(seed)??0)+1);
for(const {seed,x,y,old} of train){
  // Each board has unit total weight regardless of the shortlist length.
  const w=1/rootCounts.get(seed);
  for(let i=0;i<d;i++){for(let j=0;j<d;j++)A[i][j]+=w*x[i]*x[j];A[i][d]+=w*x[i]*(y-old);}
}
for(let i=0;i<d;i++){
  const p=A[i][i];assert(p>0);
  A[i]=A[i].map(v=>v/p);
  for(let j=0;j<d;j++)if(j!==i){const f=A[j][i];A[j]=A[j].map((v,k)=>v-f*A[i][k]);}
}
const beta=A.map(row=>row[d]);
const rows=contrasts(test,'test').map(o=>({...o,new:o.old+o.x.reduce((s,v,i)=>s+v*beta[i],0)}));
const summary={};
function rootBootstrap(xs){
  const roots=[...new Set(xs.map(x=>x.seed))].map(seed=>xs.filter(x=>x.seed===seed));
  if(!roots.length)return null;
  let state=0x9fe323ab;
  const draw=()=>{state=(1664525*state+1013904223)>>>0;return roots[state%roots.length];};
  const diffs=Array.from({length:4000},()=>{let n=0,v=0,m=0;
    for(let i=0;i<roots.length;i++)for(const x of draw()){
      n++;v+=(x.old-x.y)**2;m+=(x.new-x.y)**2;
    }
    return Math.sqrt(m/n)-Math.sqrt(v/n);
  }).sort((a,b)=>a-b);
  return [diffs[100],diffs[3899]];
}
function stats(xs){
  const rmse=k=>Math.sqrt(xs.reduce((s,x)=>s+(x[k]-x.y)**2,0)/xs.length);
  const picks=[...new Set(xs.map(x=>x.seed))].flatMap(seed=>{
    const a=xs.filter(x=>x.seed===seed).sort((a,b)=>b.new-a.new)[0];
    return a.new>=.04?[a]:[];
  });
  return {n:xs.length, v1:rmse('old'),model:rmse('new'),rmseDeltaRootBootstrap95:rootBootstrap(xs),switches:picks.length,
    delta:picks.length?picks.reduce((s,x)=>s+x.y,0)/picks.length:null,
    worst:picks.length?Math.min(...picks.map(x=>x.y)):null};
}
for(const [name,fn] of Object.entries({all:()=>true,opening:x=>x.h===0,midgame:x=>x.h===1,
  openingStop:x=>x.h===0&&x.kind==='stop-hold',midgameStop:x=>x.h===1&&x.kind==='stop-hold',
  openingHold:x=>x.h===0&&x.kind==='hold-hold',midgameHold:x=>x.h===1&&x.kind==='hold-hold'}))
  summary[name]=stats(rows.filter(fn));
console.log(JSON.stringify({alpha,beta,nTrain:train.length,nTest:rows.length,endpoints:test.endpoints,summary,rows},null,2));
