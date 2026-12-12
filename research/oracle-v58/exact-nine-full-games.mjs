import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {recommend} from '../../src/logic/oracle/index.js';
import {ExactBoundaryLimit,extendedBoundaryBatchValues} from './boundary-batch-values.mjs';
import {reachFirstRoll,v1TerminalMass} from './eight-turn-expectation.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {exactActionsFromRun} from './deep-paired-benchmark.mjs';
import {nativeProbe} from './native-tail-probe.mjs';
import {fairRollStream,summarize} from './paired-benchmark.mjs';
import {actionId,suffixBoundary,suffixScore} from './rollout-screen.mjs';

const cfg={n:96,seed:4259281000,horizon:9,tail:8,cap:250000,nativeMs:60000,batchMs:180000};
const D=7776n,DEN=D**26n;
const arms=['v1','tail8','v1First','tail9'];
const [mode,...args]=process.argv.slice(2);
class Limit extends Error {
  constructor(arm,p,status){super(status);Object.assign(this,{arm,t:p.turnsRemaining,rolls:p.rollsRemaining,status});}
}
if(mode==='measure'){
  const [batch,native,start,stop]=args;
  const {guide}=cachedV1Guide();let audited=false;
  for(let i=+start;i<+stop;i++){
    const seed=cfg.seed+i,stream=fairRollStream(seed),p=reachFirstRoll(seed,guide,cfg.horizon);
    const v1=guide(p),v1id=actionId(v1);assert.equal(v1id,actionId(recommend(p).actions[0]));
    const out={seed,v1id,points:{v1:suffixScore(p,v1,stream,guide)},failures:[],n:0,cold:0,
      exactCalls:0,turn9Calls:0,cacheHits:0,gains:null};
    const cache=new Map();
    function value(pos,arm){
      const k=JSON.stringify(pos);
      if(cache.has(k)){out.cacheHits++;return cache.get(k);}
      const raw=nativeProbe(native,pos,cfg.cap,cfg.nativeMs,{maxTurns:10});
      if(raw.status!=='SOLVED_INTEGER')throw new Limit(arm,pos,raw.status);
      const run=exactActionsFromRun(raw);cache.set(k,run);out.exactCalls++;
      if(pos.turnsRemaining===9)out.turn9Calls++;
      return run;
    }
    const choose=(pos,arm)=>{
      const run=value(pos,arm);
      const base=run.actions.find(x=>x.id===actionId(guide(pos)));assert(base);
      return run.actions.reduce((m,x)=>x.lower>m.lower?x:m,base);
    };
    let exactRoot;
    try{exactRoot=value(p,'root');}
    catch(e){if(!(e instanceof Limit))throw e;out.failures.push({arm:e.arm,t:e.t,rolls:e.rolls,status:e.status});}
    if(exactRoot){
      const fixed=exactRoot.actions.find(x=>x.id===v1id);assert(fixed);
      const best=exactRoot.actions.reduce((m,x)=>x.lower>m.lower?x:m,fixed);
      out.chosen=best.id;
      const mass=v1TerminalMass(p,guide);assert.equal(mass.first,v1id);
      const endpoints=[...mass.leaves.values()],cards=endpoints.map(x=>x.card);
      try{
        const opts={cap:cfg.cap,timeout:cfg.batchMs};
        const vals=extendedBoundaryBatchValues(batch,cards,8,opts);
        if(!audited){
          assert.deepEqual(extendedBoundaryBatchValues(batch,cards,8,{...opts,mode:'cold'}),vals);
          audited=true;out.cold=cards.length;
        }
        assert.equal(vals.denominator*D*D,DEN);assert.equal(exactRoot.denominator,DEN);
        const base=endpoints.reduce((s,x,j)=>s+x.count*vals.numerators[j],0n);
        assert(best.lower>=fixed.lower&&fixed.lower>=base);
        out.gains={all:String(best.lower-base),first:String(best.lower-fixed.lower),later:String(fixed.lower-base)};
        out.n=cards.length;
      }catch(e){if(!(e instanceof ExactBoundaryLimit))throw e;
        out.failures.push({arm:'conditional-tail',status:e.reason,capped:e.count,total:e.total});}
    }
    const c=suffixBoundary(p,v1,stream,8,guide);
    const at8={scorecard:c,currentDice:stream[20][0],turnsRemaining:8,rollsRemaining:2};
    function finish(arm,pos,action){
      try{
        const final=suffixScore(pos,action??choose(pos,arm),stream,x=>choose(x,arm));
        out.points[arm]=final;
      }catch(e){if(!(e instanceof Limit))throw e;out.failures.push({arm:e.arm,t:e.t,rolls:e.rolls,status:e.status});}
    }
    finish('tail8',at8);
    if(exactRoot){
      finish('v1First',p,v1);
      finish('tail9',p);
      if(out.chosen===v1id&&'tail9'in out.points&&'v1First'in out.points)assert.equal(out.points.tail9,out.points.v1First);
    }
    console.log(JSON.stringify(out));
  }
}else{
  assert.equal(mode,'report');
  const rs=readFileSync(args[0],'utf8').trimEnd().split('\n').map(JSON.parse);
  assert.equal(rs.length,cfg.n);rs.forEach((r,i)=>assert.equal(r.seed,cfg.seed+i));
  const ok=rs.filter(r=>arms.every(m=>Number.isInteger(r.points[m]))),q=rs.filter(r=>r.gains);
  const desc=xs=>xs.length?{n:xs.length,...summarize(xs),wins:xs.filter(x=>x>0).length,
    ties:xs.filter(x=>x===0).length,losses:xs.filter(x=>x<0).length}:null;
  const out={cfg,fullPairs:ok.length,conditionalPairs:q.length,
    failures:rs.flatMap(r=>r.failures.map(e=>({seed:r.seed,...e}))),
    ...Object.fromEntries(['n','cold','exactCalls','turn9Calls','cacheHits'].map(k=>[k,rs.reduce((s,r)=>s+r[k],0)]))};
  out.realized=Object.fromEntries([['tail8','v1'],['v1First','v1'],['tail9','v1'],['v1First','tail8'],
    ['tail9','tail8'],['tail9','v1First']].map(([a,b])=>[a+'Vs'+b,desc(ok.map(r=>r.points[a]-r.points[b]))]));
  out.conditional=Object.fromEntries(['all','first','later'].map(m=>[m,desc(q.map(r=>Number(BigInt(r.gains[m]))/Number(DEN)))]));
  console.log(JSON.stringify(out,null,2));
}
