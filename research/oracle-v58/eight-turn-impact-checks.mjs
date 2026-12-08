import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nativeProbe } from './native-tail-probe.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { reachEighth } from './eight-turn-expectation.mjs';
import { bestIds, diceFromKey } from './whole-turn-plan.mjs';
import { mathematicalReport, renderDanish } from './action-impact-report.mjs';
import { prepareWholeTurnImpact } from './whole-turn-impact.mjs';

const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const design={base:812142700,boards:12,stride:8,cap:250000,timeout:12000};
const [ordinary,extra]=process.argv.slice(2);
const sum=(rs,k)=>rs.reduce((s,r)=>s+r[k],0);
const median=(rs,k)=>{const a=rs.map(r=>r[k]).sort((a,b)=>a-b);return(a[(a.length-1)>>1]+a[a.length>>1])/2;};
function summary(rows){
  assert.equal(rows.length,design.boards);
  rows.forEach((r,i)=>{
    assert.equal(r.seed,design.base+i*design.stride);assert.equal(r.stageMatches,504);
    assert(r.matchedDirect>0&&r.actions>r.stageMatches);
  });
  return {rootActions:sum(rows,'rootActions'),stageMatches:sum(rows,'stageMatches'),
    actions:sum(rows,'actions'),directNumerators:sum(rows,'matchedDirect'),
    medianPreparationMs:median(rows,'prepareMs'),medianDirectMs:median(rows,'directMs'),
    medianReportMs:median(rows,'lookupMs'),medianExtraBytes:median(rows,'extraBytes')};
}
if(ordinary==='--frozen'){
  const f=file('eight-turn-impact-checks');
  assert.deepEqual(f.design,design);assert.deepEqual(f.summary,summary(f.rows));
  console.log('PASS: frozen exact later-roll action reports');
}else{
  const cohort=file('eight-turn-expectation-holdout').rows;
  assert(ordinary&&extra);
  const rows=Array.from({length:design.boards},(_,i)=>{
    const seed=design.base+i*design.stride,root=reachEighth(seed,cachedV1Guide().guide,null,1);
    const t=performance.now();
    const p=prepareWholeTurnImpact(extra,root,design.cap,design.timeout);
    const prepareMs=performance.now()-t;
    assert.equal(p.status,'SOLVED_INTEGER');
    assert.equal(String(p.rootValues.actions[bestIds(p.rootValues.actions)[0]]),cohort[i*design.stride].optimal);
    const q=nativeProbe(ordinary,root,design.cap,design.timeout,{maxTurns:10});
    assert.deepEqual(p.rootValues.actions,q.actions);
    assert.throws(()=>p.laterValues({...root,rollsRemaining:1,turnsRemaining:7}));
    assert.throws(()=>p.laterValues({...root,rollsRemaining:1,currentDice:[7,1,1,1,1]}));
    let stageMatches=0,actions=0,matchedDirect=0,directMs=0,lookupMs=0,example;
    for(const [rollsRemaining,stage] of p.stages.entries()){
      const keys=[...stage.keys()];
      const chosen=new Set([keys[(77+i*31)%252],keys[(171+i*83)%252]]);
      for(const [key,moves] of stage){
        const position={...root,rollsRemaining,currentDice:diceFromKey(key)};
        const r=p.laterValues(position);
        assert.deepEqual(bestIds(r.actions),moves.map(x=>x.id));
        stageMatches++;
        actions+=Object.keys(r.actions).length;
        if(!chosen.has(key))continue;
        const begin=performance.now();
        const d=nativeProbe(ordinary,position,design.cap,design.timeout,{maxTurns:10});
        directMs+=performance.now()-begin;
        assert.equal(d.status,'SOLVED_INTEGER');
        assert.equal(d.denominator,r.denominator);assert.deepEqual(d.actions,r.actions);
        matchedDirect+=Object.keys(r.actions).length;
        const start=performance.now();
        const report=p.laterReport(position);
        const rendered=renderDanish(report);
        lookupMs+=performance.now()-start;
        assert.deepEqual(report,mathematicalReport(position,d));
        assert(rendered.includes('Eksakt beregnet'));
        if(!i&&rollsRemaining===1&&!example) example=rendered.split('\n').slice(0,8).join('\n');
      }
    }
    return {seed,rootActions:Object.keys(q.actions).length,stageMatches,actions,matchedDirect,
      prepareMs,directMs:directMs/4,lookupMs:lookupMs/4,extraBytes:p.extraBytes,...(example?{example}:{})};
  });
  console.log(JSON.stringify({design,summary:summary(rows),rows},null,2));
}
