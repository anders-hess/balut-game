import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calcTotals } from '../../src/logic/scoring.js';
import { evaluate } from './action-bellman.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { actionId,suffixScore } from './rollout-screen.mjs';
import { trainingTable,wholeCardProjection,wholeCardActions } from './whole-card-value.mjs';

const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const design={
  trainingSeed:525100000,games:4096,conditionalPrior:32,materialBP:.05,
  origin:'Category score sequences from disjoint V1 games, conditioning on filled slots, Small Points and positive cells; category futures are independent in the approximation.',
  validation:'27 previously cross-checked standard 12–14 turn exact boards, never used to fit the score distributions.'
};
const cohorts=[
  ['twelve-turn-holdout',['twelve-turn-holdout-reference']],
  ['thirteen-turn-holdout',['thirteen-turn-holdout-reference','thirteen-turn-holdout-retry-reference','thirteen-turn-budget-reference']],
  ['fourteen-turn-holdout',['fourteen-turn-holdout-reference']],
];
const card=()=>Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
export function trainWholeCardValue(){
  const {guide}=cachedV1Guide(512),traces=[];
  for(let i=0;i<design.games;i++){
    const stream=fairRollStream(design.trainingSeed+i);
    const opening={turnsRemaining:28,rollsRemaining:2,scorecard:card(),currentDice:stream[0][0]};
    const row=Object.fromEntries(CATEGORIES.map(c=>[c,[]]));
    suffixScore(opening,guide(opening),stream,guide,(_p,a)=>{
      if(a.type==='SCORE_NOW')row[a.category].push(a.smallPoints);
    });
    traces.push(row);
  }
  return trainingTable(traces);
}
function fixtures(){
  const out=cohorts.flatMap(([source,refs])=>{
    const map=new Map(file(source).rows.map(r=>[r.seed,r.position]));
    return refs.flatMap(ref=>file(ref).rows.map(({seed,result})=>{
      const position=map.get(seed);assert(position);
      return {seed,position,result,ref};
    }));
  }).sort((a,b)=>a.seed-b.seed);
  assert.equal(out.length,27);
  assert.equal(new Set(out.map(x=>x.seed)).size,out.length);
  assert(out.every(x=>x.seed<design.trainingSeed||x.seed>=design.trainingSeed+design.games));
  return out;
}
function exactChecks(model){
  const closed={fours:[20,20,20,0],fives:[25,25,25,0],sixes:[30,30,30,0],
    straight:[15,15,20,20],fullHouse:[0,15,20,24],choice:[18,20,22,24],balut:[0,25,30,35]};
  let n=0;
  for(const smoothing of [null,design.conditionalPrior]){
    assert.equal(wholeCardProjection(closed,model,smoothing).value,calcTotals(closed).totalBig);
    for(const cat of CATEGORIES)for(const rollsRemaining of [0,1,2]){
      const position={scorecard:{...closed,[cat]:[...closed[cat].slice(0,3),null]},
        currentDice:[2,2,6,6,6],rollsRemaining,turnsRemaining:1};
      const truth=evaluate({...position,lookahead:1});
      const a=wholeCardActions(position,model,smoothing);
      assert.equal(a.length,truth.actions.length);
      for(const row of truth.actions){
        const q=a.find(x=>x.id===row.id);
        assert(q);
        assert(Math.abs(q.value-Number(row.lower)/Number(truth.denominator))<1e-10,row.id);
        n++;
      }
    }
  }
  return n;
}
const avg=a=>a.reduce((s,n)=>s+n,0)/a.length;
const {guide}=cachedV1Guide(512);
function audit({seed,position,result,ref},model){
  const d=BigInt(result.denominator);
  const values=Object.fromEntries(Object.entries(result.actions).map(([id,q])=>[id,BigInt(q)]));
  const top=Object.values(values).reduce((a,b)=>a>b?a:b);
  const regret=id=>Number(top-values[id])/Number(d);
  const baseline=actionId(guide(position)),truth=Object.keys(values).filter(id=>values[id]===top);
  const measure=(s)=>{
    const a=wholeCardActions(position,model,s),base=a.find(x=>x.id===baseline);
    assert.deepEqual(a.map(x=>x.id).sort(),Object.keys(values).sort());
    let wrongOrTied=0,material=0;
    for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){
      const delta=Number(values[a[i].id]-values[a[j].id])/Number(d);
      if(Math.abs(delta)<design.materialBP)continue;
      material++;
      if(delta<0||a[i].value===a[j].value)wrongOrTied++;
    }
    // These are diagnostic shortlist ceilings with exact adjudication,
    // not score gains achievable by the empirical model on its own.
    const short=a.slice(0,3).map(x=>x.id);
    return {leader:a[0].id,regret:regret(a[0].id),material,wrongOrTied,short,
      exactShortlistRegret:Math.min(...short.map(regret)),
      exactShortlistWithV1Regret:Math.min(regret(baseline),...short.map(regret)),
      gapAbsError:avg(a.map(x=>Math.abs(x.value-base.value-
        Number(values[x.id]-values[baseline])/Number(d))))};
  };
  return {seed,ref,turns:position.turnsRemaining,rolls:position.rollsRemaining,
    actions:Object.keys(values).length,baseline,baselineRegret:regret(baseline),
    truth,ordinal:measure(null),conditioned:measure(design.conditionalPrior)};
}
function stats(rows){
  const count=f=>rows.reduce((s,x)=>s+Number(f(x)),0);
  const report=key=>({
    exactBest:count(r=>r[key].regret===0),
    meanRegret:avg(rows.map(r=>r[key].regret)),
    wins:count(r=>r[key].regret<r.baselineRegret),losses:count(r=>r[key].regret>r.baselineRegret),
    materialPairs:count(r=>r[key].material),wrongOrTied:count(r=>r[key].wrongOrTied),
    exactBestInTopThree:count(r=>r[key].exactShortlistRegret===0),
    exactBestInTopThreeOrV1:count(r=>r[key].exactShortlistWithV1Regret===0),
    exactTopThreeOrV1Regret:avg(rows.map(r=>r[key].exactShortlistWithV1Regret)),
    meanGapAbsError:count(r=>r[key].gapAbsError*r.actions)/count(r=>r.actions)
  });
  return {roots:rows.length,actions:count(r=>r.actions),
    v1:{exactBest:count(r=>r.baselineRegret===0),meanRegret:avg(rows.map(r=>r.baselineRegret))},
    ordinal:report('ordinal'),conditioned:report('conditioned')};
}
const entry=process.argv[1]===fileURLToPath(import.meta.url);
if(entry&&process.argv[2]==='--frozen'){
  const r=file('whole-card-value-audit');
  assert.deepEqual(r.design,design);assert.deepEqual(stats(r.rows),r.summary);
  assert.deepEqual(r.rows.map(x=>x.seed),fixtures().map(x=>x.seed));
  console.log('PASS: frozen exact cohorts and aggregate');
}else if(entry){
  const start=performance.now(),model=trainWholeCardValue();
  const checkedExactActions=exactChecks(model);
  const rows=fixtures().map(f=>audit(f,model));
  console.log(JSON.stringify({design,checkedExactActions,summary:stats(rows),rows,
    elapsedMs:Math.round(performance.now()-start)},null,2));
}
