import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {recommend} from '../../src/logic/oracle/index.js';
import {makeDeepSolver} from './deep-paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary,suffixScore} from './rollout-screen.mjs';
import {applyReroll,fairRollStream,summarize} from './paired-benchmark.mjs';
import {root,solve} from './exact-eight-joint-policy.mjs';
import {guide} from './forced-category-hold-transfer.mjs';

const cfg={n:128,seed:4259161000,tail:7,cap:100000,timeout:30000};
const DEN=7776n**22n;
const arms=['tail7','category','joint'];
const [mode,...args]=process.argv.slice(2);
if(mode==='measure'){
  const [batch,native,start,stop]=args;
  const exact=makeDeepSolver(native,cfg.cap,cfg.timeout);
  let audited=false;
  for(let i=+start;i<+stop;i++){
    const seed=cfg.seed+i,stream=fairRollStream(seed),r=root(seed,true);
    const {p,a}=r;assert.equal(actionId(recommend(p).actions[0]),actionId(a));
    const base=suffixBoundary(p,a,stream,7,guide);
    const take=(action,chooseScore)=>{
      if(action.type==='SCORE_NOW')return applyScore(p.scorecard,p.currentDice,action);
      const dice=applyReroll(p.currentDice,action.held,stream[20][2]);
      return applyScore(p.scorecard,dice,chooseScore(dice));
    };
    let cp=base,jp=base,gain={category:'0',joint:'0'},went=false,n=0,cold=0;
    if(p.rollsRemaining===1){
      const plan=solve(batch,r,!audited,undefined,true);audited=true;
      cp=take(a.type==='SCORE_NOW'?plan.bestBank:a,plan.chooseScore);
      jp=take(plan.jointAction,plan.chooseScore);
      gain={category:String(plan.gain[1]),joint:String(plan.gain[7])};
      went=true;({resolved:n,cold}=plan);
    }else assert.equal(a.type,'SCORE_NOW');
    const exactCache=new Map(),finishes=new Map();
    const tailStats={exact:0,cache:0};
    function choose(pos){
      const k=JSON.stringify(pos);
      if(exactCache.has(k)){tailStats.cache++;return exactCache.get(k);}
      const out=exact(pos);assert.equal(out.status,'EXACT','no tail fallback');
      const v1=guide(pos),q=out.actions.find(x=>x.id===actionId(v1));assert(q);
      const best=out.actions.reduce((m,x)=>x.lower>m.lower?x:m,q);
      exactCache.set(k,best);tailStats.exact++;return best;
    }
    const finish=card=>{
      const k=JSON.stringify(card);
      if(finishes.has(k))return finishes.get(k);
      const pos={scorecard:card,currentDice:stream[21][0],turnsRemaining:7,rollsRemaining:2};
      const final=suffixScore(pos,choose(pos),stream,choose);
      finishes.set(k,final);return final;
    };
    const v1=suffixScore(p,a,stream,guide);
    const points=Object.fromEntries([['v1',v1],...arms.map((m,i)=>[m,finish([base,cp,jp][i])])]);
    console.log(JSON.stringify({seed,went,points,gain,changed:{category:JSON.stringify(cp)!==JSON.stringify(base),
      joint:JSON.stringify(jp)!==JSON.stringify(base)},n,cold,tailStats}));
  }
}else{
  assert.equal(mode,'report');
  const rs=readFileSync(args[0],'utf8').trimEnd().split('\n').map(JSON.parse);
  assert.equal(rs.length,cfg.n);rs.forEach((r,i)=>assert.equal(r.seed,cfg.seed+i));
  const bp=(r,m)=>Number(BigInt(r.gain[m]))/Number(DEN);
  const out={cfg,reached:rs.filter(r=>r.went).length,n:rs.reduce((s,r)=>s+r.n,0),
    cold:rs.reduce((s,r)=>s+r.cold,0),tailSolves:rs.reduce((s,r)=>s+r.tailStats.exact,0),
    tailCacheHits:rs.reduce((s,r)=>s+r.tailStats.cache,0)};
  const desc=xs=>({...summarize(xs),wins:xs.filter(x=>x>0).length,ties:xs.filter(x=>x===0).length,losses:xs.filter(x=>x<0).length});
  out.realized=Object.fromEntries([['tail7','v1'],['category','v1'],['joint','v1'],['category','tail7'],
    ['joint','tail7'],['joint','category']].map(([a,b])=>[a+'Vs'+b,desc(rs.map(r=>r.points[a]-r.points[b]))]));
  out.conditional={categoryVsTail7:desc(rs.map(r=>bp(r,'category'))),
    jointVsTail7:desc(rs.map(r=>bp(r,'joint'))),jointVsCategory:desc(rs.map(r=>bp(r,'joint')-bp(r,'category')))};
  out.changed=Object.fromEntries(['category','joint'].map(m=>[m,rs.filter(r=>r.changed[m]).length]));
  console.log(JSON.stringify(out,null,2));
}
