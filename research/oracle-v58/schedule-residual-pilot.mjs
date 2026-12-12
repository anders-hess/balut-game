import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { recommend } from '../../src/logic/oracle/index.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { delta, features, predict, trainRidge } from './afterstate-score-model.mjs';
import { boundaryBatchValues } from './boundary-batch-values.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { prefix } from './five-turn-scoring-prefix.mjs';
import { fairRollStream, summarize } from './paired-benchmark.mjs';
import { actionId, applyScore, suffixBoundary } from './rollout-screen.mjs';

const design = {
  trainBase: 4258961000, trainN: 64, trainDice: 4240101000, trainPairs: 8,
  testBase: 4258962000, testN: 96, testDice: 4240111000, testPairs: 16,
  horizons: [24,16], lambda: .08, minGain: .10, tail: 7,
};
const tailDen = 7776n**BigInt(3*design.tail);
const toNumber = (n,d) => Number(n)/Number(d);
const [mode, ...args] = process.argv.slice(2);
const rawRows = path => readFileSync(path,'utf8').trimEnd().split('\n').map(JSON.parse);
const phase = i => design.horizons[i%2];
const candidate = (values) => {
  const j = values.reduce((a,v,i)=>v>values[a]?i:a,0);
  return values[j]>=design.minGain ? j : 0;
};

if (mode==='fit') {
  const [path]=args;
  const rows=rawRows(path);
  assert.equal(rows.length,design.trainN);
  const x = rows.flatMap((r,i)=>{
    assert.equal(r.seed,design.trainBase+i);assert.equal(r.t,phase(i));assert.equal(r.pairs,design.trainPairs);
    return r.x.slice(1).map((vector,j)=>{
      const y=toNumber(BigInt(r.n[j+1]),tailDen*BigInt(r.pairs));
      return {x:vector,y,w:1/(r.x.length-1),residual:y-r.schedule[j+1]};
    });
  });
  assert(x.length>=design.trainN);
  console.log(JSON.stringify({design, trainSha:createHash('sha256').update(readFileSync(path)).digest('hex'),
    rows:x.length, direct:trainRidge(x,design.lambda),
    correction:trainRidge(x.map(r=>({...r,y:r.residual})),design.lambda)},null,2));
} else if (mode==='summarize') {
  const [path]=args;
  const rows=rawRows(path);
  assert.equal(rows.length,design.testN);
  rows.forEach((r,i)=>{assert.equal(r.seed,design.testBase+i);assert.equal(r.t,phase(i));});
  const methods=['schedule','direct','anchored'];
  const report={exactValues:rows.reduce((s,r)=>s+r.evaluated,0),coldValues:rows.reduce((s,r)=>s+r.coldValues,0)};
  const summary=(r,m)=>{
    const z=r.map(p=>toNumber(BigInt(p.n[m]),tailDen*BigInt(design.testPairs)));
    const edited=r.filter(x=>x.choices[m]!==x.base);
    const scratch=r.map((x,i)=>({x,g:z[i]})).filter(({x})=>x.choices[m]!==x.base&&
      (x.base.endsWith(':0')||x.choices[m].endsWith(':0')));
    return {...summarize(z),switches:edited.length,
      scratch:{toZero:scratch.filter(({x})=>x.choices[m].endsWith(':0')&&!x.base.endsWith(':0')).length,
        fromZero:scratch.filter(({x})=>x.base.endsWith(':0')&&!x.choices[m].endsWith(':0')).length,
        betweenZeros:scratch.filter(({x})=>x.base.endsWith(':0')&&x.choices[m].endsWith(':0')).length,
        totalDelta:scratch.reduce((s,{g})=>s+g,0)}};

  };
  for (const [k,r] of [['balanced',rows],...design.horizons.map(t=>[t,rows.filter(r=>r.t===t)])]) {
    report[k]=Object.fromEntries(methods.map(m=>[m,summary(r,m)]));
    for (const other of ['direct','schedule'])report[k]['anchoredMinus'+other]=summarize(
      r.map(p=>toNumber(BigInt(p.n.anchored)-BigInt(p.n[other]),tailDen*BigInt(design.testPairs))));
  }
  console.log(JSON.stringify(report,null,2));
} else {
  assert(['train','test'].includes(mode));
  const [binary,begin,end,artifact]=args;
  const train=mode==='train';
  const base=train?design.trainBase:design.testBase, db=train?design.trainDice:design.testDice;
  const pairs=train?design.trainPairs:design.testPairs;
  assert(Number.isInteger(+begin)&&Number.isInteger(+end)&&+begin>=0&&+begin<+end&&+end<=(train?design.trainN:design.testN));
  const model=train?null:JSON.parse(readFileSync(artifact,'utf8'));
  if(model)assert.deepEqual(model.design,design);
  const {guide}=cachedV1Guide(512);
  let checked=false;
  for(let i=+begin;i<+end;i++){
    const seed=base+i,t=phase(i),{p,a}=prefix(seed,guide,t);
    if(i<8)assert.equal(actionId(recommend(p).actions[0]),actionId(a));
    const s=evaluateFeasibleSchedule({...p,rollsRemaining:0,adaptiveTurns:1});
    assert.equal(s.status,'FEASIBLE_LOWER');
    const aid=actionId(a);
    const chosen=s.actions.find(v=>v.id===aid);assert(chosen);
    // Keep V1 first for exact ties. Remaining-scorecard schedule evaluates
    // all legal categories, including legal zeroes, on the very same dice.
    const acts=[chosen,...s.actions.filter(v=>v.id!==aid).sort((a,b)=>a.id.localeCompare(b.id))];
    const baseline=features(applyScore(p.scorecard,p.currentDice,a));
    const x=acts.map(b=>delta(features(applyScore(p.scorecard,p.currentDice,b)),baseline));
    const schedule=acts.map(b=>toNumber(b.lower-chosen.lower,s.denominator));
    assert(schedule[0]===0&&x[0].every(v=>v===0));
    const choice=train?null:{
      schedule:candidate(schedule),
      direct:candidate(x.map(v=>predict(model.direct,v))),
      anchored:candidate(x.map((v,j)=>schedule[j]+predict(model.correction,v))),
    };
    const sel=train?acts.map((_,j)=>j):[...new Set([0,...Object.values(choice)])];
    const n=Array(acts.length).fill(0n);
    let evaluated=0,coldValues=0;
    if(sel.length>1){
      for(let j=0;j<pairs;j+=4){
        const cards=[];
        for(let l=j;l<Math.min(pairs,j+4);l++){
          const stream=fairRollStream(db+32*i+l);
          for(const k of sel)cards.push(suffixBoundary(p,acts[k],stream,design.tail,guide));
        }
        const q=boundaryBatchValues(binary,cards,design.tail);
        assert.equal(q.denominator,tailDen);
        if(!checked&&j===0){
          assert.deepEqual(boundaryBatchValues(binary,cards,design.tail,{mode:'cold'}),q);
          checked=true;coldValues+=cards.length;
        }
        q.numerators.forEach((v,k)=>{const a=k%sel.length;n[sel[a]]+=v-q.numerators[k-a];});
        evaluated+=cards.length;
      }
    }
    const row={seed,t,pairs,base:aid,evaluated,coldValues};
    if(train)Object.assign(row,{ids:acts.map(v=>v.id),x,schedule,n:n.map(String)});
    else Object.assign(row,{
      choices:Object.fromEntries(Object.entries(choice).map(([m,k])=>[m,acts[k].id])),
      n:Object.fromEntries(Object.entries(choice).map(([m,k])=>[m,String(n[k])])),
    });
    console.log(JSON.stringify(row));
  }
}
