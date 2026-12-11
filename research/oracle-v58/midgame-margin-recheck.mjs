import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {summarize} from './paired-benchmark.mjs';
import {root,panel} from './causal-score-panels.mjs';

const D=7776n**12n, first=3950000000, n=128;
const propose=4040000000, confirm=4050000000, evaluate=4060000000;
assert(first+n<propose && propose+n*16<confirm && confirm+n*48<evaluate && evaluate+n*32<2**32);
const above=(sum,count)=>4n*sum>=BigInt(count)*D;
const near=sum=>above(sum,16)&&5n*sum<=48n*D;
assert(near(4n*D)&&near(48n*D/5n)&&!near(4n*D-1n)&&!near(48n*D/5n+1n));
const cli=process.argv.slice(2);
if(cli[0]==='summary'){
  const files=cli.slice(1).map(p=>JSON.parse(readFileSync(p))).flat();
  files.sort((a,b)=>a.seed-b.seed);
  assert.equal(files.length,n);
  files.forEach((r,i)=>assert.equal(r.seed,first+i));
  const stats=k=>{
    const v=files.map(r=>r[k]??0);
    return {better:v.filter(x=>x>0).length,worse:v.filter(x=>x<0).length,...summarize(v)};
  };
  const rejected=files.filter(r=>r.recheck&&!r.accepted);
  console.log(JSON.stringify({first,n,propose,confirm,evaluate,
    eligible:files.filter(x=>x.eligible).length,pooledSwitches:files.filter(x=>x.pooled).length,
    rechecked:files.filter(x=>x.recheck).length,retained:files.filter(x=>x.recheck&&x.accepted).length,
    rejected:rejected.length,avoidedEstimatedLosses:rejected.filter(x=>x.pool<0).length,
    lostEstimatedGains:rejected.filter(x=>x.pool>0).length,
    avoidedLossSum:rejected.reduce((s,r)=>s-Math.min(0,r.pool),0),
    lostGainSum:rejected.reduce((s,r)=>s+Math.max(0,r.pool),0),
    pool:stats('pool'),candidate:stats('candidate'),paired:stats('delta'),rows:files},null,2));
} else {
  const [binary,loArg,hiArg]=cli, lo=Number(loArg??0), hi=Number(hiArg??n);
  assert(Number.isInteger(lo)&&Number.isInteger(hi)&&0<=lo&&lo<hi&&hi<=n);
  const rows=[];
  for(let i=lo;i<hi;i++){
    const seed=first+i,{guide}=cachedV1Guide(256), r=root(seed,guide);
    if(!r){rows.push({seed,eligible:false});continue;}
    const get=(state,start,count)=>panel(binary,state,start,count,guide).sums.map(x=>x.strong);
    const q=get(r,propose+16*i,16);
    const j=q.reduce((best,v,k)=>v>q[best]?k:best,r.base), margin=q[j]-q[r.base];
    if(j===r.base||!above(margin,16)){rows.push({seed,t:r.t,eligible:true,pooled:false});continue;}
    const pair={t:r.t,cards:[r.cards[r.base],r.cards[j]]};
    const recheck=near(margin);
    const diff=(start,count)=>{const [a,b]=get(pair,start,count);return b-a;};
    const independent=recheck?diff(confirm+48*i,48):null;
    const accepted=!recheck||above(independent,48);
    const original=Number(margin)/Number(16n*D), holdout=Number(diff(evaluate+32*i,32))/Number(32n*D);
    rows.push({seed,t:r.t,eligible:true,pooled:true,recheck,accepted,original,
      validation:independent===null?null:Number(independent)/Number(48n*D),
      pool:holdout,candidate:accepted?holdout:0,delta:accepted?0:-holdout});
  }
  console.log(JSON.stringify(rows));
}
