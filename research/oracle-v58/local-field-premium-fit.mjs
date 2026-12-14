import fs from 'node:fs';
import assert from 'node:assert/strict';
import {extract} from './local-field-premium.mjs';
import {summarize} from './paired-benchmark.mjs';
const [dev,test]=process.argv.slice(2).map(p=>JSON.parse(fs.readFileSync(p,'utf8')));
const alpha=0.35, gate=.04;
function solve(xs,indices){
  const n=indices.length;
  const a=indices.map((k,i)=>Array.from({length:n+1},(_,j)=>i===j?alpha:0));
  for(const z of xs)for(let i=0;i<n;i++){
    const u=z.x[indices[i]]/z.n;
    for(let j=0;j<n;j++)a[i][j]+=u*z.x[indices[j]];
    a[i][n]+=u*(z.actual-z.old);
  }
  for(let i=0;i<n;i++){
    const p=a[i][i];assert(p>0);
    a[i]=a[i].map(v=>v/p);
    for(let j=0;j<n;j++)if(i!==j){const f=a[j][i];a[j]=a[j].map((v,k)=>v-f*a[i][k]);}
  }
  return [0,1,2,3].map(k=>indices.includes(k)?a[indices.indexOf(k)][n]:0);
}
const tr=extract(dev.rows,'test');
const fixed=solve(tr,[0,2]),flexible=solve(tr,[0,1,2,3]);
if(!test){console.log(JSON.stringify({alpha,gate,fixed,flexible}));process.exit();}
assert(dev.cfg.suffixBase+128*dev.rows.length<test.cfg.rootBase);
assert(test.cfg.rootBase+2048<test.cfg.suffixBase);
assert(dev.rows.every(r=>test.rows.every(t=>r.seed!==t.seed)));
for(const r of test.rows)for(const panel of ['train','test']){
  const n=test.cfg[panel];
  const reconstruct=branch=>branch.reduce((s,[z,w])=>s+w*r.labels[z][panel].mean/36,0);
  assert(r.branches.every(arm=>arm.reduce((s,[z,w])=>s+w,0)===36));
  const baseline=reconstruct(r.branches[0]);
  for(let j=0;j<r.actions.length;j++){
    const a=r.actions[j];
    const exactWeighted=Number(BigInt(a[panel+'Sum']))/Number(BigInt(test.denominator))/n;
    assert(Math.abs(reconstruct(r.branches[j])-baseline-a[panel].mean)<1e-12);
    assert(Math.abs(exactWeighted-a[panel].mean)<1e-12);
  }
}
const predict=(x,b)=>x.reduce((s,v,i)=>s+v*b[i],0);
const rows=extract(test.rows,'test').map(z=>({...z,fixed:z.old+predict(z.x,fixed),flexible:z.old+predict(z.x,flexible)}));
const devFit={alpha,gate,fixed,flexible};
const rmse=(rows,field)=>Math.sqrt(rows.reduce((s,x)=>s+(x[field]-x.actual)**2,0)/rows.length);
function stats(xs,field){
  const groups=[...new Set(xs.map(x=>x.seed))].map(s=>xs.filter(x=>x.seed===s));
  let state=0x9fe323ab;
  const rng=()=>{state=(1664525*state+1013904223)>>>0;return groups[Math.floor(state/4294967296*groups.length)];};
  const interval=Array.from({length:4000},()=>{const r=groups.flatMap(rng);return rmse(r,field)-rmse(r,'old');}).sort((a,b)=>a-b);
  const picks=groups.map(g=>g.slice().sort((a,b)=>b[field]-a[field])[0]).filter(x=>x[field]>gate);
  return {compared:xs.length,roots:groups.length,rmse:rmse(xs,field),v1RMSE:rmse(xs,'old'),
    pairedRootBootstrap95:[interval[100],interval[3899]],changes:picks.length,changedEffect:summarize(picks.map(x=>x.actual)),
    worst:picks.sort((a,b)=>a.actual-b.actual).slice(0,3)};
}
const summary=Object.fromEntries(['opening','midgame','combined'].map((name,h)=>{
  const xs=h===2?rows:rows.filter(r=>r.phase===h);
  return [name,Object.fromEntries(['fixed','flexible'].map(field=>[field,stats(xs,field)]))];
}));
console.log(JSON.stringify({devFit,cfg:test.cfg,endpoints:test.endpoints,summary,rows},null,2));
