import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {recommend} from '../../src/logic/oracle/index.js';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {features} from './distill-hold-features.mjs';
import {delta,predict,trainRidge} from './afterstate-score-model.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {fairRollStream,summarize} from './paired-benchmark.mjs';
import {position,nominate,guide} from './forced-category-hold-transfer.mjs';

const C={trainSeed:4259071000,nTrain:48,testSeed:4259072000,nTest:48,phases:[8,16],diceSeed:4240241000,pairs:24,tail:7,lambda:.08,margin:.05};
const D=7776n,T=D**21n,HT=D*T;
const scale=(v,d)=>Number(v)/Number(d);
const [mode,...args]=process.argv.slice(2);
const read=p=>readFileSync(p,'utf8').trimEnd().split('\n').map(JSON.parse);
function setup(root){
  const {p,a}=root,z=nominate(p,a);
  const vectors=z.actions.map(({a})=>features(p.scorecard,a.category,a.score));
  const outcomes=z.forced.map(j=>vectors[j]);
  const x=z.weights.map(w=>outcomes[0].map((_,k)=>w.reduce((s,[j,n])=>s+outcomes[j][k]*n/Number(D),0)));
  return {p,z,x:x.map(v=>delta(v,x[z.ref]))};
}
function exact(binary,p,z,cold){
  const ids=[...new Set(z.forced)];
  const cards=ids.map(j=>{const {a,d}=z.actions[j];return applyScore(p.scorecard,d,a);});
  const q=boundaryBatchValues(binary,cards,7);assert.equal(q.denominator,T);
  if(cold)assert.deepEqual(boundaryBatchValues(binary,cards,7,{mode:'cold'}),q);
  const byId=new Map(ids.map((j,i)=>[j,q.numerators[i]]));
  const roll=z.forced.map(j=>byId.get(j));
  const values=z.weights.map(w=>w.reduce((s,[j,n])=>s+roll[j]*BigInt(n),0n));
  return {d:values.map(v=>v-values[z.ref]),n:cards.length,cold:cold?cards.length:0};
}
export {setup};
if (import.meta.main) {
if(mode==='parity'){
  let n=0;
  for(const [t,start,count] of [[8,C.trainSeed,C.nTrain],...C.phases.map((t,i)=>[t,C.testSeed+i*C.nTest,C.nTest])]){
    for(let i=0;i<count;i++){
      const r=position(start+i,t);if(!r)continue;
      assert.equal(actionId(recommend(r.p).actions[0]),actionId(r.a));n++;
    }
  }
  console.log('V1 entry point parity: '+n+' eligible roots');
}else if(mode==='train'){
  const [bin,start,stop]=args;let audited=false;
  for(let i=+start;i<+stop;i++){
    const seed=C.trainSeed+i, r=position(seed,8);
    if(!r){console.log(JSON.stringify({seed,skip:true}));continue;}
    const {p,z,x}=setup(r),q=exact(bin,p,z,!audited);audited=true;
    const rows=x.flatMap((v,k)=>k===z.ref?[]:[{x:v,y:scale(q.d[k],HT),w:1/(x.length-1)}]);
    console.log(JSON.stringify({seed,n:q.n,cold:q.cold,rows}));
  }
}else if(mode==='freeze'){
  const rs=read(args[0]);assert.equal(rs.length,C.nTrain);
  rs.forEach((r,i)=>assert.equal(r.seed,C.trainSeed+i));
  const rows=rs.flatMap(r=>r.rows??[]);
  const weights=trainRidge(rows,C.lambda);assert(weights.every(Number.isFinite));
  console.log(JSON.stringify({config:C,weights,nRoots:rs.filter(r=>!r.skip).length,nContrasts:rows.length,
    exact:rs.reduce((s,r)=>s+(r.n??0),0),cold:rs.reduce((s,r)=>s+(r.cold??0),0)},null,2));
}else if(mode==='test'){
  const [bin,modelPath,start,stop]=args,model=JSON.parse(readFileSync(modelPath));
  assert.deepEqual(model.config,C);let cold8=false,cold16=false;
  for(let i=+start;i<+stop;i++){
    const t=C.phases[Math.floor(i/C.nTest)],seed=C.testSeed+i,r=position(seed,t);
    if(!r){console.log(JSON.stringify({seed,t,skip:true}));continue;}
    const {p,z,x}=setup(r);
    const pred=x.map(v=>predict(model.weights,v));assert.equal(pred[z.ref],0);
    const k=pred.reduce((b,v,i)=>v>pred[b]?i:b,z.ref);
    const choices={original:z.original,aligned:z.aligned,refit:pred[k]>=C.margin?k:z.ref};
    const ids=[...new Set([z.ref,...Object.values(choices)])];
    let d=Array(x.length).fill(0n),n=0,cold=0,oracle;
    if(t===8){
      const q=exact(bin,p,z,!cold8);cold8=true;({d,n,cold}=q);
      oracle=d.reduce((b,v)=>v>b?v:b,0n);
    }else if(ids.length>1){
      for(let j=0;j<C.pairs;j+=4){
        const cards=Array.from({length:4},(_,l)=>fairRollStream(C.diceSeed+i*32+j+l)).flatMap(
          stream=>ids.map(id=>suffixBoundary(p,z.holds[id],stream,7,guide)));
        const q=boundaryBatchValues(bin,cards,7);assert.equal(q.denominator,T);
        if(!cold16){assert.deepEqual(boundaryBatchValues(bin,cards,7,{mode:'cold'}),q);cold=cards.length;cold16=true;}
        n+=cards.length;
        q.numerators.forEach((v,j)=>{const a=j%ids.length;d[ids[a]]+=v-q.numerators[j-a];});
      }
    }
    console.log(JSON.stringify({seed,t,base:actionId(z.holds[z.ref]),oracle:oracle?.toString(),
      choices:Object.fromEntries(Object.entries(choices).map(([m,k])=>[m,actionId(z.holds[k])])),
      delta:Object.fromEntries(Object.entries(choices).map(([m,k])=>[m,d[k].toString()])),n,cold}));
  }
}else{
  assert.equal(mode,'report');
  const rs=read(args[0]);assert.equal(rs.length,C.nTest*C.phases.length);
  rs.forEach((r,i)=>{assert.equal(r.seed,C.testSeed+i);assert.equal(r.t,C.phases[Math.floor(i/C.nTest)]);});
  const out={config:C};
  for(const t of C.phases){
    const rr=rs.filter(r=>r.t===t),e=rr.filter(r=>!r.skip),den=t===8?HT:T*BigInt(C.pairs);
    const v=(r,m)=>scale(BigInt(r.delta?.[m]??0),den);
    const methods=['original','aligned','refit'];
    out[t]={eligible:e.length,exact:e.reduce((s,r)=>s+r.n,0),cold:e.reduce((s,r)=>s+r.cold,0)};
    for(const m of methods){
      const ds=rr.map(r=>v(r,m));
      out[t][m]={...summarize(ds),changed:e.filter(r=>r.choices[m]!==r.base).length,
        better:ds.filter(d=>d>0).length,worse:ds.filter(d=>d<0).length};
    }
    out[t].refitMinusAligned=summarize(rr.map(r=>v(r,'refit')-v(r,'aligned')));
    if(t===8){
      const o=r=>scale(BigInt(r.oracle??0),HT);
      out[t].conditionalBest=summarize(rr.map(o));
      out[t].refitRegret=summarize(rr.map(r=>o(r)-v(r,'refit')));
    }
  }
  console.log(JSON.stringify(out,null,2));
}

}
