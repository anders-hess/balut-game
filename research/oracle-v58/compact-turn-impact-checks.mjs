import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DIST } from '../../src/logic/oracle/probabilities.js';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { reachEighth } from './eight-turn-expectation.mjs';
import { prepareWholeTurnImpact } from './whole-turn-impact.mjs';
import { bestIds, diceKey } from './whole-turn-plan.mjs';
import { renderDanish } from './action-impact-report.mjs';

const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const design={base:812142700,boards:24,stride:5,cap:250000,timeout:12000};
const [full,compact]=process.argv.slice(2);
const sum=(rs,k)=>rs.reduce((s,r)=>s+r[k],0);
const median=(rs,k)=>{const a=rs.map(r=>r[k]).sort((a,b)=>a-b);return(a[(a.length-1)>>1]+a[a.length>>1])/2;};
function summary(rows){
  assert.equal(rows.length,design.boards);
  rows.forEach((r,i)=>{
    assert.equal(r.seed,design.base+i*design.stride);assert.equal(r.stageMatches,504);
    assert(r.actions>r.stageMatches&&r.compactBytes<r.fullBytes);
  });
  return {rootActions:sum(rows,'rootActions'),stageMatches:sum(rows,'stageMatches'),actions:sum(rows,'actions'),
    medianFullMs:median(rows,'fullMs'),medianCompactMs:median(rows,'compactMs'),
    medianFullBytes:median(rows,'fullBytes'),medianCompactBytes:median(rows,'compactBytes'),
    reduction:1-sum(rows,'compactBytes')/sum(rows,'fullBytes')};
}
if(full==='--frozen'){
  const f=file('compact-turn-impact-checks');
  assert.deepEqual(f.design,design);assert.deepEqual(f.summary,summary(f.rows));
  console.log('PASS: compact exact turn payload and frozen action parity');
}else{
  const cohort=file('eight-turn-expectation-holdout').rows;
  assert(full&&compact);
  const rows=Array.from({length:design.boards},(_,i)=>{
    const seed=design.base+i*design.stride,root=reachEighth(seed,cachedV1Guide().guide,null,1);
    const get=(bin,includePlan)=>{
      const start=performance.now();
      const p=prepareWholeTurnImpact(bin,root,design.cap,design.timeout,{includePlan});
      assert.equal(p.status,'SOLVED_INTEGER');
      return {p,ms:performance.now()-start};
    };
    let a,b;
    if(i%2){b=get(compact,false);a=get(full,true);}
    else{a=get(full,true);b=get(compact,false);}
    assert(!b.p.stages);
    assert.deepEqual(a.p.rootValues,b.p.rootValues);
    assert.equal(String(b.p.rootValues.actions[bestIds(b.p.rootValues.actions)[0]]),cohort[i*design.stride].optimal);
    assert.equal(a.p.extraBytes,b.p.extraBytes);
    if(!i){
      const cap=prepareWholeTurnImpact(compact,root,1,design.timeout,{includePlan:false});
      assert.equal(cap.status,'STATE_LIMIT');assert.equal(cap.laterValues,undefined);
    }
    let stageMatches=0,actions=0;
    for(const rollsRemaining of [0,1])for(const [j,{values:currentDice}] of DIST[5].entries()){
      const position={...root,rollsRemaining,currentDice};
      const x=a.p.laterValues(position),y=b.p.laterValues(position);
      assert.deepEqual(x,y);
      assert.deepEqual(bestIds(y.actions),a.p.stages[rollsRemaining].get(diceKey(currentDice)).map(m=>m.id));
      if(j===(i*53+42)%252){
        assert.equal(renderDanish(a.p.laterReport(position)),renderDanish(b.p.laterReport(position)));
      }
      actions+=Object.keys(y.actions).length;
      stageMatches++;
    }
    return {seed,rootActions:Object.keys(b.p.rootValues.actions).length,stageMatches,actions,
      fullMs:a.ms,compactMs:b.ms,fullBytes:a.p.valueFieldsBytes,compactBytes:b.p.valueFieldsBytes};
  });
  console.log(JSON.stringify({design,summary:summary(rows),rows},null,2));
}
