import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {DIST,uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
import {scoreCell} from '../../src/logic/oracle/scoring.js';
import {actionId,applyScore} from './rollout-screen.mjs';
import {predict,trainRidge} from './afterstate-score-model.mjs';
import {summarize} from './paired-benchmark.mjs';
import {phase,quota} from './local-choice-quota-model.mjs';
import {reachOption} from './local-slot-option.mjs';
import {fix} from './local-score-aware-hold-model.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';

const cfg={lambda:.35,margin:.10,gap:.22};
const names=['bpiv','bonus','numberOpportunity','choiceQuota','zeros','straight','fullHouse','balut','midgameTimesBPIV'];
const numbers=new Set(['fours','fives','sixes']);
const diceLookup=new Map();
for(const category of CATEGORIES)for(const {values} of DIST[5]){
  const score=scoreCell(category,values);
  diceLookup.set('score:'+category+':'+score,values);
}
const nulls=row=>row.filter(v=>v===null).length;
const sum=row=>row.reduce((s,v)=>s+(v??0),0);
const quotaChoice=row=>quota('choice',nulls(row),BIG_POINT_RULES.choice.threshold-sum(row));
const diff=(a,b)=>a.map((v,i)=>v-b[i]);

function feature(p,key,card){
  const [,category,raw]=key.split(':'),smallPoints=Number(raw);
  assert(CATEGORIES.includes(category));
  const dice=diceLookup.get(key);
  assert(dice);
  const a={type:'SCORE_NOW',category,smallPoints};
  const after=applyScore(p.scorecard,dice,a);
  if(card)assert.deepEqual(after,card);
  const v=bpivScoreNow(category,dice,p.scorecard,p.turnsRemaining);
  assert.equal(v.smallPoints,smallPoints);
  const before=p.scorecard[category],next=after[category];
  const h=nulls(before)+2;
  const numberOpportunity=numbers.has(category)?2*(reachOption(category,next,h)-reachOption(category,before,h)):0;
  const choiceQuota=category==='choice'?2*(quotaChoice(next)-quotaChoice(before)):0;
  return [v.bpiv,v.breakdown.bonusBigDelta,numberOpportunity,choiceQuota,
    Number(smallPoints===0),Number(category==='straight'&&smallPoints>0),
    Number(category==='fullHouse'&&smallPoints>0),Number(category==='balut'&&smallPoints>0),
    phase(p.turnsRemaining)===1?v.bpiv:0];
}
function train(panel){
  const xs=panel.rows.flatMap(r=>{
    const f=r.labels.map(label=>feature(r.p,label.key,label.card));
    const a=r.labels.map(l=>(l.train.mean*panel.cfg.train+l.test.mean*panel.cfg.test)/(panel.cfg.train+panel.cfg.test));
    const n=r.labels.length;
    return f.flatMap((x,i)=>f.slice(0,i).map((y,j)=>{
      const d=diff(x,y);
      return {x:d,y:a[i]-a[j]-d[0],w:2/(n*(n-1))};
    }));
  });
  assert(xs.length>0&&xs.every(r=>r.x.length===names.length));
  return {beta:trainRidge(xs,cfg.lambda),pairs:xs.length};
}
function options(p,a,guide,beta){
  const stop=guide({...p,rollsRemaining:0}), memo=new Map();
  function evaluate(dice){
    const id=dice.slice().sort((x,y)=>x-y).join('');
    if(!memo.has(id)){
      const pp={...p,currentDice:dice,rollsRemaining:0},v=guide(pp),s=fix(pp,v);
      const f=feature(pp,actionId(s));
      memo.set(id,{old:v.bpiv,new:f[0]+predict(beta,f)});
    }
    return memo.get(id);
  }
  const opts=[stop,...uniqueSubsets(p.currentDice).filter(h=>h.length===3||h.length===4).map(held=>({type:'REROLL',held}))];
  const scores=opts.map(candidate=>{
    if(candidate.type==='SCORE_NOW')return {a:candidate,...evaluate(p.currentDice)};
    return DIST[5-candidate.held.length].reduce((x,{values,prob})=>{
      const q=evaluate([...candidate.held,...values]);
      return {a:candidate,old:x.old+prob*q.old,new:x.new+prob*q.new};
    },{a:candidate,old:0,new:0});
  });
  const base=scores.find(x=>actionId(x.a)===actionId(a));
  assert(base&&Math.abs(base.old-a.bpiv)<1e-10);
  const key=o=>o.a.type==='SCORE_NOW'?0:5-o.a.held.length;
  const alts=scores.filter(o=>actionId(o.a)!==actionId(a)&&base.old-o.old<=cfg.gap)
    .sort((a,b)=>b.old-a.old).filter((o,i,rs)=>rs.findIndex(x=>key(x)===key(o))===i);
  return [base,...alts];
}
function test(cal,model){
  const {guide}=cachedV1Guide();
  const rows=cal.rows.map(r=>{
    const f=r.labels.map(l=>feature(r.p,l.key,l.card));
    const predictLabel=x=>x[0]+predict(model.beta,x);
    const deriv=r.branches.map(z=>z.reduce((s,[j,w])=>s+w*predictLabel(f[j]),0)/36);
    const opts=options(r.p,guide(r.p),guide,model.beta);
    assert.deepEqual(opts.map(x=>actionId(x.a)),r.actions.map(x=>actionId(x.a)));
    opts.forEach((v,i)=>assert(Math.abs(v.new-deriv[i])<1e-12&&Math.abs(v.old-r.actions[i].q)<1e-12));
    const preds=diff(deriv,deriv.map(()=>deriv[0])), best=preds.reduce((j,v,i)=>v>preds[j]?i:j,0);
    const selected=preds[best]>=cfg.margin?best:0;
    const cols=r.actions.map(({a,q,train,test})=>({id:actionId(a),old:q-r.actions[0].q,actual:test.mean,diagnostic:train.mean}));
    return {i:r.i,seed:r.seed,h:r.h,k:r.k,selected,preds,cols};
  });
  return {rows,summary:Object.fromEntries(['opening','midgame'].map((m,h)=>{
    const g=rows.filter(r=>r.h===h), changes=g.filter(r=>r.selected!==0);
    const mse=model=>Math.sqrt(g.reduce((s,r)=>s+r.cols.slice(1).reduce((t,a,i)=>
      t+((model?r.preds[i+1]:a.old)-a.actual)**2,0)/(r.cols.length-1),0)/g.length);
    return [m,{roots:g.length,changes:changes.length,positive:changes.filter(r=>r.cols[r.selected].actual>0).length,
      rmsOld:mse(false),rmsNew:mse(true),
      estimated:summarize(g.map(r=>r.preds[r.selected])),
      diagnostic:summarize(g.map(r=>r.cols[r.selected].diagnostic)),
      heldout:summarize(g.map(r=>r.cols[r.selected].actual)),
      worst:g.slice().sort((a,b)=>a.cols[a.selected].actual-b.cols[b.selected].actual)[0].i}];
  }))};
}
const source=JSON.parse(readFileSync(new URL('./local-last-roll-teacher-results.json',import.meta.url)));
const fresh=JSON.parse(readFileSync(new URL('./local-last-roll-teacher-fresh.json',import.meta.url)));
assert(source.cfg.suffixBase+128*source.rows.length<fresh.cfg.rootBase);
assert(fresh.cfg.rootBase+2048<fresh.cfg.suffixBase);
const training=new Set(source.rows.map(r=>JSON.stringify(r.p.scorecard)));
assert(fresh.rows.every(r=>!training.has(JSON.stringify(r.p.scorecard))));
const model=train(source),evals=test(fresh,model);
console.log(JSON.stringify({cfg,features:names,model,trainRoots:source.rows.length,testRoots:fresh.rows.length,
  summary:evals.summary},null,2).slice(0,-2)+',\n  "rows":[\n'+evals.rows.map(x=>'    '+JSON.stringify(x)).join(',\n')+'\n  ]\n}');
