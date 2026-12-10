import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nativeProbe } from './native-tail-probe.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { reachEighth } from './eight-turn-expectation.mjs';
import { bestIds, diceFromKey, readLaterRolls } from './whole-turn-plan.mjs';

const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const design={seedBase:812142700,boards:32,stride:4,cap:250000,timeoutMs:12000};
const q50=a=>{const x=[...a].sort((a,b)=>a-b);return (x[(x.length-1)>>1]+x[x.length>>1])/2;};
const q95=a=>[...a].sort((a,b)=>a-b)[Math.ceil(a.length*.95)-1];

function solve(p,binary){
  const begin=performance.now();
  const r=nativeProbe(binary,p,design.cap,design.timeoutMs,{maxTurns:10,withPlan:true});
  assert.equal(r.status,'SOLVED_INTEGER');
  const stages=readLaterRolls(r.laterRolls,p.scorecard);
  return {r,stages,ms:performance.now()-begin};
}
function experiment(ordinary,fast){
  const cohort=file('eight-turn-expectation-holdout').rows;
  return Array.from({length:design.boards},(_,i)=>{
    const seed=design.seedBase+i*design.stride;
    assert.equal(cohort[i*design.stride].seed,seed);
    const p=reachEighth(seed,cachedV1Guide().guide,null,1);
    let base, tuned;
    if(i%2){tuned=solve(p,fast);base=solve(p,ordinary);}
    else{base=solve(p,ordinary);tuned=solve(p,fast);}
    assert.deepEqual(tuned.r.actions,base.r.actions);
    assert.deepEqual(tuned.r.laterRolls,base.r.laterRolls);
    assert.equal(tuned.r.states,base.r.states);
    assert.equal(tuned.r.denominator,base.r.denominator);
    assert.equal(String(Object.values(tuned.r.actions).reduce((a,b)=>a>b?a:b)),
      cohort[i*design.stride].optimal);
    let spotChecks=0, cachedMs=0, standaloneMs=0;
    for(const [rollsRemaining,stage] of tuned.stages.entries()){
      // A stage lookup returns all optimal ties. In four disjoint boards,
      // check one deterministic hypothetical roll per later stage by
      // issuing a separate ordinary exact calculation from that position.
      const key=[...stage.keys()][(i*53+97)%stage.size];
      if(i%8===0){
        const then=performance.now();
        const r=nativeProbe(ordinary,{...p,rollsRemaining,currentDice:diceFromKey(key)},
          design.cap,design.timeoutMs,{maxTurns:10});
        standaloneMs+=performance.now()-then;
        assert.equal(r.status,'SOLVED_INTEGER');
        assert.deepEqual(stage.get(key).map(x=>x.id),bestIds(r.actions));
        spotChecks++;
      }
      const begin=performance.now();
      for(let j=0;j<10000;j++)assert(stage.get(key).length);
      cachedMs+=(performance.now()-begin)/10000;
    }
    return {seed,states:tuned.r.states,rootActions:Object.keys(tuned.r.actions).length,
      planRows:tuned.stages.reduce((s,x)=>s+x.size,0),planBytes:Buffer.byteLength(JSON.stringify(tuned.r.laterRolls)),
      baseMs:base.ms,tunedMs:tuned.ms,spotChecks,cachedMs,standaloneMs};
  });
}
function summary(rows){
  assert.equal(rows.length,design.boards);
  rows.forEach((r,i)=>{
    assert.equal(r.seed,design.seedBase+i*design.stride);assert.equal(r.planRows,504);
    assert.equal(r.spotChecks,i%8===0?2:0);
  });
  const stat=k=>{const x=rows.map(r=>r[k]);return {median:q50(x),p95:q95(x),max:Math.max(...x)};};
  const sum=k=>rows.reduce((s,r)=>s+r[k],0);
  return {baseMs:stat('baseMs'),tunedMs:stat('tunedMs'),boardSpeedup:q50(rows.map(r=>r.baseMs/r.tunedMs)),
    planBytes:stat('planBytes'),rootActions:sum('rootActions'),planRows:sum('planRows'),
    spotChecks:sum('spotChecks'),secondsForStandaloneSpotChecks:sum('standaloneMs')/1000,
    cachedPairMs:stat('cachedMs')};
}
const [ordinary,fast]=process.argv.slice(2);
if(ordinary==='--frozen'){
  const a=file('eight-turn-plan-speed');
  assert.deepEqual(a.design,design);assert.deepEqual(a.summary,summary(a.rows));
  console.log('PASS: frozen exact whole-turn timing and completeness');
}else{
  assert(ordinary&&fast);
  const rows=experiment(ordinary,fast);
  console.log(JSON.stringify({design,summary:summary(rows),rows},null,2));
}
