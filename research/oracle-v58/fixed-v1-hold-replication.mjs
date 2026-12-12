import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {recommend} from '../../src/logic/oracle/index.js';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {predict} from './afterstate-score-model.mjs';
import {actionId,suffixBoundary} from './rollout-screen.mjs';
import {fairRollStream,summarize} from './paired-benchmark.mjs';
import {position,guide} from './forced-category-hold-transfer.mjs';
import {setup} from './fixed-v1-hold-fit.mjs';

const cfg={turns:16,n:128,seed:4259101000,diceSeed:4240271000,panels:2,panelSize:32,tail:7};
const T=7776n**21n,den=T*BigInt(cfg.panelSize);
const model=JSON.parse(readFileSync(new URL('./fixed-v1-hold-fit-model.json',import.meta.url)));
assert.equal(model.weights.length,31);
assert.equal(model.config.trainSeed,4259071000);
assert.equal(model.config.margin,.05);
const methods=['refit','aligned','original'];
const [mode,...args]=process.argv.slice(2);
if(mode==='measure'){
  const [bin,start,stop]=args;let audited=false;
  for(let i=+start;i<+stop;i++){
    const seed=cfg.seed+i,r=position(seed,cfg.turns);
    if(!r){console.log(JSON.stringify({seed,skip:true}));continue;}
    const {p,z,x}=setup(r);assert.equal(actionId(recommend(p).actions[0]),actionId(r.a));
    const pred=x.map(v=>predict(model.weights,v));assert.equal(pred[z.ref],0);
    const k=pred.reduce((b,v,i)=>v>pred[b]?i:b,z.ref);
    const choices={refit:pred[k]>=model.config.margin?k:z.ref,aligned:z.aligned,original:z.original};
    const ids=[...new Set([z.ref,...Object.values(choices)])];
    const acc=Array.from({length:cfg.panels},()=>Array(x.length).fill(0n));
    let n=0,cold=0;
    if(ids.length>1){
      for(let j=0;j<cfg.panels*cfg.panelSize;j+=8){
        const cards=Array.from({length:8},(_,l)=>fairRollStream(cfg.diceSeed+i*128+j+l)).flatMap(
          stream=>ids.map(id=>suffixBoundary(p,z.holds[id],stream,cfg.tail,guide)));
        const q=boundaryBatchValues(bin,cards,cfg.tail);assert.equal(q.denominator,T);
        if(!audited){
          assert.deepEqual(boundaryBatchValues(bin,cards,cfg.tail,{mode:'cold'}),q);
          audited=true;cold+=cards.length;
        }
        n+=cards.length;
        const box=acc[Math.floor(j/cfg.panelSize)];
        q.numerators.forEach((v,j)=>{const a=j%ids.length;box[ids[a]]+=v-q.numerators[j-a];});
      }
    }
    console.log(JSON.stringify({seed,base:actionId(z.holds[z.ref]),
      choices:Object.fromEntries(methods.map(m=>[m,actionId(z.holds[choices[m]])])),
      panels:acc.map(d=>Object.fromEntries(methods.map(m=>[m,String(d[choices[m]])]))),n,cold}));
  }
}else{
  assert.equal(mode,'report');
  const rs=readFileSync(args[0],'utf8').trimEnd().split('\n').map(JSON.parse);
  assert.equal(rs.length,cfg.n);rs.forEach((r,i)=>assert.equal(r.seed,cfg.seed+i));
  const e=rs.filter(r=>!r.skip);
  const bp=(r,m,j)=>Number(BigInt(r.panels?.[j]?.[m]??0))/Number(den);
  const avg=(r,m)=>(bp(r,m,0)+bp(r,m,1))/2;
  const out={cfg,eligible:e.length,exact:e.reduce((s,r)=>s+r.n,0),cold:e.reduce((s,r)=>s+r.cold,0)};
  for(const m of methods){
    const changed=e.filter(r=>r.base!==r.choices[m]),ds=rs.map(r=>avg(r,m));
    const mcVar=rs.reduce((s,r)=>s+(bp(r,m,0)-bp(r,m,1))**2/4,0)/rs.length;
    out[m]={...summarize(ds),mcSeOfMean:Math.sqrt(mcVar/rs.length),changed:changed.length,better:ds.filter(x=>x>0).length,
      worse:ds.filter(x=>x<0).length,panelMeans:[0,1].map(j=>summarize(rs.map(r=>bp(r,m,j))).mean),
      positiveBoth:changed.filter(r=>bp(r,m,0)>0&&bp(r,m,1)>0).length,
      negativeBoth:changed.filter(r=>bp(r,m,0)<0&&bp(r,m,1)<0).length,
      oppositeSigns:changed.filter(r=>bp(r,m,0)*bp(r,m,1)<0).length};
  }
  out.refitMinusAligned=summarize(rs.map(r=>avg(r,'refit')-avg(r,'aligned')));
  out.refitMinusOriginal=summarize(rs.map(r=>avg(r,'refit')-avg(r,'original')));
  out.refitWithoutLargest=(out.refit.mean*cfg.n-out.refit.max)/(cfg.n-1);
  out.independentPositive=Boolean(out.refit.approx95?.[0]>0);
  console.log(JSON.stringify(out,null,2));
}
