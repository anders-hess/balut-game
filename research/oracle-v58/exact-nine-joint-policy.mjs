import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ExactBoundaryLimit} from './boundary-batch-values.mjs';
import {root,solve} from './exact-eight-joint-policy.mjs';
import {summarize} from './paired-benchmark.mjs';

const cfg={n:48,seed:4259191000,horizon:9,tail:8,cap:250000,timeout:180000};
const den=7776n**25n;
const variants=['V1','category','hold','categoryHold','timing','categoryTiming','holdTiming','joint'];
const [mode,...args]=process.argv.slice(2);
if(mode==='measure'){
  const [bin,start,stop]=args;let audited=false;
  for(let i=+start;i<+stop;i++){
    const seed=cfg.seed+i,x=root(seed,false,cfg.horizon);
    if(!x){console.log(JSON.stringify({seed,status:'NOT_REACHED'}));continue;}
    try{
      const data=solve(bin,x,!audited);audited=true;
      console.log(JSON.stringify({seed,status:'EXACT',...data}));
    }catch(e){
      if(!(e instanceof ExactBoundaryLimit))throw e;
      console.log(JSON.stringify({seed,status:e.reason,capped:e.count,total:e.total}));
    }
  }
}else if(mode==='native'){
  const [bin,native]=args;let n=0,actions=0;
  for(let i=0;i<cfg.n&&n<4;i++){
    const x=root(cfg.seed+i,false,cfg.horizon);if(!x)continue;
    actions+=solve(bin,x,false,native).nativeChecks;n++;
  }
  assert.equal(n,4);console.log(JSON.stringify({roots:n,actions}));
}else{
  assert.equal(mode,'report');
  const rs=readFileSync(args[0],'utf8').trimEnd().split('\n').map(JSON.parse);
  assert.equal(rs.length,cfg.n);rs.forEach((r,i)=>assert.equal(r.seed,cfg.seed+i));
  const exact=rs.filter(r=>r.status==='EXACT');
  const failures=rs.filter(r=>!['EXACT','NOT_REACHED'].includes(r.status));
  const bp=n=>Number(n)/Number(den);
  const desc=(rows,fn)=>{
    const xs=rows.map(r=>bp(r.d?fn(r.d.map(BigInt)):0n));
    return {...summarize(xs),better:xs.filter(x=>x>0).length,worse:xs.filter(x=>x<0).length};
  };
  const out={cfg,reached:rs.filter(r=>r.status!=='NOT_REACHED').length,solved:exact.length,
    notReached:rs.filter(r=>r.status==='NOT_REACHED').length,failures,
    exactSum:exact.reduce((s,r)=>s+r.n,0),cold:exact.reduce((s,r)=>s+r.cold,0),stops:exact.filter(r=>r.stopped).length};
  out.fallbackPolicy=Object.fromEntries(variants.slice(1).map((m,i)=>[m,desc(rs,v=>v[i+1])]));
  out.solvedJoint=exact.length?desc(exact,v=>v[7]):null;
  out.holdWithCategory=desc(rs,v=>v[3]-v[1]);
  out.categoryHoldInteraction=desc(rs,v=>v[3]-v[1]-v[2]);
  out.timingWithBoth=desc(rs,v=>v[7]-v[3]);
  out.strictTimingSwitches={
    fromBank:exact.filter(r=>r.stopped&&r.exactTiming==='roll').length,
    fromRoll:exact.filter(r=>!r.stopped&&r.exactTiming==='bank').length,
  };
  console.log(JSON.stringify(out,null,2));
}
