import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {recommend} from '../../src/logic/oracle/index.js';
import {ExactBoundaryLimit,extendedBoundaryBatchValues} from './boundary-batch-values.mjs';
import {reachFirstRoll,v1TerminalMass} from './eight-turn-expectation.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {nativeProbe} from './native-tail-probe.mjs';
import {actionId} from './rollout-screen.mjs';
import {summarize} from './paired-benchmark.mjs';

const cfg={n:64,seed:4259251000,horizon:9,tail:8,cap:250000,nativeMs:60000,batchMs:180000};
const D=7776n,den=D**26n;
const cmp=(a,b)=>a>b?1:a<b?-1:0;
const [mode,...args]=process.argv.slice(2);
if(mode==='measure'){
  const [batch,native,start,stop]=args;
  const {guide}=cachedV1Guide();let audited=false;
  for(let i=+start;i<+stop;i++){
    const seed=cfg.seed+i,p=reachFirstRoll(seed,guide,cfg.horizon);
    const v1=actionId(recommend(p).actions[0]);
    assert.equal(v1,actionId(guide(p)));
    const ref=nativeProbe(native,p,cfg.cap,cfg.nativeMs,{maxTurns:10});
    if(ref.status!=='SOLVED_INTEGER'){
      assert(['STATE_LIMIT','TIMEOUT'].includes(ref.status));
      console.log(JSON.stringify({seed,status:ref.status,phase:'root',v1}));continue;
    }
    const mass=v1TerminalMass(p,guide);assert.equal(v1,mass.first);
    const endpoints=[...mass.leaves.values()];
    const cards=endpoints.map(x=>x.card);
    let r,cold=0;
    try{
      const opt={cap:cfg.cap,timeout:cfg.batchMs};
      r=extendedBoundaryBatchValues(batch,cards,cfg.tail,opt);
      if(!audited){
        assert.deepEqual(extendedBoundaryBatchValues(batch,cards,cfg.tail,{...opt,mode:'cold'}),r);
        cold=cards.length;audited=true;
      }
    }catch(e){
      if(!(e instanceof ExactBoundaryLimit))throw e;
      console.log(JSON.stringify({seed,status:e.reason,phase:'baseline-tail',v1,capped:e.count,total:e.total}));continue;
    }
    assert.equal(r.denominator*D*D,den);assert.equal(ref.denominator,den);
    const base=endpoints.reduce((s,x,j)=>s+x.count*r.numerators[j],0n);
    const fixed=ref.actions[v1];assert.equal(typeof fixed,'bigint');
    if(v1.startsWith('score:'))assert.equal(base,fixed);
    const pairs=Object.entries(ref.actions).sort((a,b)=>cmp(b[1],a[1])||a[0].localeCompare(b[0]));
    const best=pairs[0][1];assert(best>=fixed&&fixed>=base);
    const optimal=pairs.filter(([,v])=>v===best).map(([id])=>id);
    const afterFirst=fixed-base,first=best-fixed,all=best-base;
    assert.equal(first+afterFirst,all);
    console.log(JSON.stringify({seed,status:'EXACT',dice:p.currentDice,v1,optimal,actions:pairs.length,
      top:pairs.slice(0,3).map(([a,q])=>[a,String(q-fixed)]),base:String(base),
      first:String(first),afterFirst:String(afterFirst),all:String(all),states:ref.states,
      endpoints:cards.length,cold,orderedRerollOutcomes:mass.orderedRerollOutcomes}));
  }
}else{
  assert.equal(mode,'report');
  const rs=readFileSync(args[0],'utf8').trimEnd().split('\n').map(JSON.parse);
  assert.equal(rs.length,cfg.n);rs.forEach((r,i)=>assert.equal(r.seed,cfg.seed+i));
  const ok=rs.filter(r=>r.status==='EXACT');
  const bp=(r,m)=>Number(BigInt(r[m]??0))/Number(den);
  const desc=(rows,m)=>{
    const x=rows.map(r=>bp(r,m));return {...summarize(x),strict:x.filter(v=>v>0).length};
  };
  const sums=keys=>Object.fromEntries(keys.map(m=>[m,ok.reduce((s,r)=>s+r[m],0)]));
  const out={cfg,solved:ok.length,failures:rs.filter(r=>r.status!=='EXACT'),
    ...sums(['actions','endpoints','cold','orderedRerollOutcomes']),maxStates:Math.max(...ok.map(r=>r.states))};
  const fields=['all','first','afterFirst'];
  out.fallbackPolicy=Object.fromEntries(fields.map(m=>[m,desc(rs,m)]));
  out.solvedOnly=Object.fromEntries(fields.map(m=>[m,desc(ok,m)]));
  out.byV1=Object.fromEntries(['hold:','score:'].map(k=>{
    const v=ok.filter(r=>r.v1.startsWith(k));return [k.slice(0,-1),{n:v.length,...(v.length?{first:desc(v,'first'),later:desc(v,'afterFirst')}:{} )}];
  }));
  out.strictTiming=ok.filter(r=>r.optimal.every(a=>a.split(':')[0]!==r.v1.split(':')[0])).length;
  const exemplar=ok.reduce((a,b)=>!a||bp(b,'first')>bp(a,'first')?b:a,null);
  if(exemplar)out.largestFirst={seed:exemplar.seed,dice:exemplar.dice,v1:exemplar.v1,optimal:exemplar.optimal,
    marginBP:bp(exemplar,'first'),top:exemplar.top.map(([a,q])=>[a,Number(BigInt(q))/Number(den)])};
  console.log(JSON.stringify(out,null,2));
}
