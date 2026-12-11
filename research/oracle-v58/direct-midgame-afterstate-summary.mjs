import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {predict,trainRidge} from './afterstate-score-model.mjs';

const D=7776n**21n, lambda=.08, threshold=.10;
const [verb,...args]=process.argv.slice(2);
function load(file,start,n){
  const raw=readFileSync(file,'utf8'), rows=raw.trimEnd().split('\n').map(JSON.parse);
  assert.equal(rows.length,64);
  rows.forEach((r,i)=>{
    assert.equal(r.seed,start+i);
    assert.equal(r.t,i%2===0?18:15);
    if(r.eligible){
      assert.equal(r.count,n);
      assert.equal(r.acts.length,r.y.length);
      assert.equal(r.acts.length,r.x.length);
      assert.equal(r.y[0],'0');
      assert(r.x[0].every(x=>x===0));
    }
  });
  return {rows,sha256:createHash('sha256').update(raw).digest('hex')};
}
function value(r,i){return Number(BigInt(r.y[i]))/Number(BigInt(r.count)*D);}
if(verb==='train'){
  const {rows,sha256}=load(args[0],4258861000,8);
  const eligible=Object.fromEntries([18,15].map(t=>[t,rows.filter(r=>r.eligible&&r.t===t).length]));
  assert(eligible[18]>0&&eligible[15]>0);
  const training=rows.flatMap(r=>r.eligible?r.x.slice(1).map((x,i)=>({x,y:value(r,i+1),w:1/(eligible[r.t]*(r.x.length-1))})):[]);
  const model=trainRidge(training,lambda);
  assert(model.every(Number.isFinite));
  console.log(JSON.stringify({lambda,threshold,eligible,cases:training.length,trainSha256:sha256,model},null,2));
}else{
  assert.equal(verb,'eval');
  const artifact=JSON.parse(readFileSync(args[0],'utf8'));
  assert.equal(artifact.threshold,threshold);
  const {rows,sha256}=load(args[1],4258862000,12);
  const out=rows.map(r=>{
    if(!r.eligible)return {seed:r.seed,t:r.t,eligible:false,d:0,p:0};
    const fit=r.x.map(x=>predict(artifact.model,x));
    const top=fit.reduce((best,v,j)=>v>fit[best]?j:best,0);
    const choice=fit[top]>=threshold?top:0;
    const pooled=r.acts.indexOf(r.pooled);assert(pooled>=0);
    return {seed:r.seed,t:r.t,eligible:true,base:r.acts[0],choice:r.acts[choice],pooled:r.pooled,
      gap:fit[choice],d:value(r,choice),p:value(r,pooled)};
  });
  writeFileSync(args[2],out.map(r=>JSON.stringify(r)).join('\n')+'\n');
  function summary(xs){
    const n=xs.length,m=xs.reduce((a,b)=>a+b,0)/n;
    const hw=(n===32?2.039514:1.998341)*Math.sqrt(xs.reduce((a,b)=>a+(b-m)**2,0)/(n-1)/n);
    return {m,low:m-hw,high:m+hw,win:xs.filter(x=>x>0).length,loss:xs.filter(x=>x<0).length,tie:xs.filter(x=>x===0).length};
  }
  for(const t of [18,15,null]){
    const block=out.filter(x=>t===null||x.t===t);
    console.log(JSON.stringify({t,n:block.length,eligible:block.filter(x=>x.eligible).length,
      changedD:block.filter(x=>x.choice!==x.base).length,changedP:block.filter(x=>x.pooled!==x.base).length,
      directVsV1:summary(block.map(x=>x.d)),pooledVsV1:summary(block.map(x=>x.p)),directVsPooled:summary(block.map(x=>x.d-x.p))}));
  }
  console.log('testSha256='+sha256);
}
