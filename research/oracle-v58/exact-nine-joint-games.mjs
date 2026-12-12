import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {recommend} from '../../src/logic/oracle/index.js';
import {makeDeepSolver} from './deep-paired-benchmark.mjs';
import {ExactBoundaryLimit} from './boundary-batch-values.mjs';
import {actionId,applyScore,suffixBoundary,suffixScore} from './rollout-screen.mjs';
import {applyReroll,fairRollStream,summarize} from './paired-benchmark.mjs';
import {root,solve} from './exact-eight-joint-policy.mjs';
import {guide} from './forced-category-hold-transfer.mjs';

const cfg={n:96,seed:4259221000,horizon:9,tail:8,cap:250000,timeout:60000};
const DEN=7776n**25n, turn=28-cfg.horizon;
const [mode,...args]=process.argv.slice(2);
class TailLimit extends Error {
  constructor(arm,p,status){super(status);Object.assign(this,{arm,t:p.turnsRemaining,rolls:p.rollsRemaining,status});}
}
if(mode==='measure'){
  const [batch,native,start,stop]=args;
  const exact=makeDeepSolver(native,cfg.cap,cfg.timeout,{maxTurns:10});
  let audited=false;
  for(let i=+start;i<+stop;i++){
    const seed=cfg.seed+i,stream=fairRollStream(seed),r=root(seed,true,cfg.horizon);
    const {p,a}=r;assert.equal(actionId(recommend(p).actions[0]),actionId(a));
    const base=suffixBoundary(p,a,stream,cfg.tail,guide);
    const take=(action,chooseScore)=>{
      if(action.type==='SCORE_NOW')return applyScore(p.scorecard,p.currentDice,action);
      const dice=applyReroll(p.currentDice,action.held,stream[turn][2]);
      return applyScore(p.scorecard,dice,chooseScore(dice));
    };
    let cp=base,jp=base,gain={category:'0',joint:'0'},route='NOT_REACHED',n=0,cold=0;
    if(p.rollsRemaining===1){
      try{
        const plan=solve(batch,r,!audited,undefined,true);audited=true;
        cp=take(a.type==='SCORE_NOW'?plan.bestBank:a,plan.chooseScore);
        jp=take(plan.jointAction,plan.chooseScore);
        gain={category:String(plan.gain[1]),joint:String(plan.gain[7])};
        route='EXACT';({resolved:n,cold}=plan);
      }catch(e){if(!(e instanceof ExactBoundaryLimit))throw e;route=e.reason;}
    }else assert.equal(a.type,'SCORE_NOW');
    const exactCache=new Map(),finishes=new Map(),counts={exact:0,turn8:0,cache:0};
    function finish(card,h,arm){
      const k=JSON.stringify([h,card]);
      if(finishes.has(k))return finishes.get(k);
      function choose(pos){
        const id=JSON.stringify(pos);
        if(exactCache.has(id)){counts.cache++;return exactCache.get(id);}
        const result=exact(pos);if(result.status!=='EXACT')throw new TailLimit(arm,pos,result.status);
        const defaultMove=guide(pos),q=result.actions.find(x=>x.id===actionId(defaultMove));assert(q);
        const best=result.actions.reduce((m,x)=>x.lower>m.lower?x:m,q);
        exactCache.set(id,best);counts.exact++;
        if(pos.turnsRemaining===8)counts.turn8++;
        return best;
      }
      const pos={scorecard:card,currentDice:stream[28-h][0],turnsRemaining:h,rollsRemaining:2};
      const final=suffixScore(pos,choose(pos),stream,choose);
      finishes.set(k,final);return final;
    }
    const p8={scorecard:base,currentDice:stream[20][0],turnsRemaining:8,rollsRemaining:2};
    const card7=suffixBoundary(p8,guide(p8),stream,7,guide);
    const points={v1:suffixScore(p,a,stream,guide)};
    let failure=null;
    try{
      points.tail7=finish(card7,7,'tail7');
      points.tail8=finish(base,8,'tail8');
      points.category=finish(cp,8,'category');
      points.joint=finish(jp,8,'joint');
    }catch(e){
      if(!(e instanceof TailLimit))throw e;
      failure={arm:e.arm,t:e.t,rolls:e.rolls,status:e.status};
    }
    console.log(JSON.stringify({seed,route,points,gain,changed:{category:JSON.stringify(cp)!==JSON.stringify(base),
      joint:JSON.stringify(jp)!==JSON.stringify(base)},n,cold,counts,failure}));
  }
}else{
  assert.equal(mode,'report');
  const rs=readFileSync(args[0],'utf8').trimEnd().split('\n').map(JSON.parse);
  assert.equal(rs.length,cfg.n);rs.forEach((r,i)=>assert.equal(r.seed,cfg.seed+i));
  const bp=(r,m)=>Number(BigInt(r.gain[m]))/Number(DEN);
  const out={cfg,coverage:Object.fromEntries(['EXACT','NOT_REACHED','STATE_LIMIT','TIME_LIMIT'].map(
    m=>[m,rs.filter(r=>r.route===m).length])),n:rs.reduce((s,r)=>s+r.n,0),cold:rs.reduce((s,r)=>s+r.cold,0),
    tailSolves:rs.reduce((s,r)=>s+r.counts.exact,0),turn8Solves:rs.reduce((s,r)=>s+r.counts.turn8,0),
    tailCacheHits:rs.reduce((s,r)=>s+r.counts.cache,0),
    tailFailures:rs.filter(r=>r.failure).map(r=>({seed:r.seed,...r.failure}))};
  const desc=xs=>xs.length?{n:xs.length,...summarize(xs),wins:xs.filter(x=>x>0).length,
    ties:xs.filter(x=>x===0).length,losses:xs.filter(x=>x<0).length}:null;
  out.realized=Object.fromEntries([['tail7','v1'],['tail8','v1'],['category','v1'],['joint','v1'],
    ['tail8','tail7'],['category','tail8'],['joint','tail8'],['joint','category']].map(([a,b])=>
    [a+'Vs'+b,desc(rs.filter(r=>!r.failure).map(r=>r.points[a]-r.points[b]))]));
  out.conditional={categoryVsTail8:desc(rs.map(r=>bp(r,'category'))),
    jointVsTail8:desc(rs.map(r=>bp(r,'joint'))),jointVsCategory:desc(rs.map(r=>bp(r,'joint')-bp(r,'category')))};
  out.changed=Object.fromEntries(['category','joint'].map(m=>[m,rs.filter(r=>r.changed[m]).length]));
  console.log(JSON.stringify(out,null,2));
}
