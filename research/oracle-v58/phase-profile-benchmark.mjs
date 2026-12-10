import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nativeProbe } from './native-tail-probe.mjs';

const load = name => JSON.parse(readFileSync(name));
const file = name => load(new URL('./' + name + '.json', import.meta.url));
const packed = file('packed-state-key-benchmark-results').rows;
const r12 = file('twelve-turn-holdout-results').rows;
const r13 = file('thirteen-turn-holdout-results').rows;
const retry = new Map(file('thirteen-turn-holdout-retry-results').rows.map(x=>[x.seed,x.result]));
const cases=packed.filter((_,i)=>[0,1,2,3,4,7,9,10,12].includes(i)).map(({seed,base})=>{
  const root=[...r12,...r13].find(x=>x.seed===seed);
  assert.deepEqual((retry.get(seed) ?? root.result).actions,base.actions);
  return {...root, result:base};
});
const design = { seeds: cases.map(x=>x.seed), cap12:1500000, cap13:2000000, timeoutMs:180000 };
const keys=['stop','hold','choose','reduce'];
function verify(r, row, measured) {
  for(const k of ['status','states','denominator','actions']) assert.deepEqual(r[k],row.result[k]);
  assert(Number.isFinite(r.solverMs)&&r.solverMs>0);
  if(!measured) { assert.equal(r.phases,undefined); return; }
  let n=0, measuredNs=0, prev=0;
  for(const p of r.phases) {
    assert(p.depth>prev && p.depth<row.position.turnsRemaining);
    assert(Number.isSafeInteger(p.states)&&p.states>0);
    for(const k of keys) {
      assert(Number.isSafeInteger(p[k])&&p[k]>0);
      measuredNs+=p[k];
    }
    prev=p.depth;
    n+=p.states;
  }
  assert.equal(n,r.states);
  assert(measuredNs<r.solverMs*1000000);
}
function measure(binary,row,measured) {
  const maxTurns=row.position.turnsRemaining;
  const { actions,denominator,...m }=nativeProbe(binary,row.position,maxTurns===12?design.cap12:design.cap13,
    design.timeoutMs,{maxTurns,researchLargeStateCap:true});
  assert(actions);
  const r={...m,denominator:String(denominator),
    actions:Object.fromEntries(Object.entries(actions).map(([id,q])=>[id,String(q)]))};
  verify(r,row,measured);
  return r;
}
function test(base,profile,i) {
  const row=cases[i],order=i%2?['profile','base']:['base','profile'];
  const r={seed:row.seed, order};
  for(const k of order) r[k]=measure(k==='base'?base:profile,row,k==='profile');
  return r;
}
function summarize(rows) {
  assert.equal(rows.length,cases.length);
  const byDepth={}, sum={stop:0,hold:0,choose:0,reduce:0};
  let actions=0,states=0,baseMs=0,profileMs=0;
  for(const [i,row] of cases.entries()){
    const r=rows[i];
    assert.equal(r.seed,row.seed);
    assert.deepEqual(r.order,i%2?['profile','base']:['base','profile']);
    verify(r.base,row,false); verify(r.profile,row,true);
    baseMs+=r.base.solverMs; profileMs+=r.profile.solverMs;
    actions+=Object.keys(r.base.actions).length; states+=r.base.states;
    for(const p of r.profile.phases) {
      const d=byDepth[p.depth]??={states:0,stop:0,hold:0,choose:0,reduce:0};
      d.states+=p.states;
      for(const k of keys){d[k]+=p[k];sum[k]+=p[k];}
    }
  }
  const elapsedNs=profileMs*1000000;
  const shares=Object.fromEntries(keys.map(k=>[k,sum[k]/elapsedNs]));
  shares.other=1-Object.values(shares).reduce((a,b)=>a+b,0);
  return {actions,states,baseMs,profileMs,instrumentedRatio:profileMs/baseMs,shares,byDepth};
}
const [mode,...rest]=process.argv.slice(2);
if(mode==='--offsets') console.log(cases.map((_,i)=>i).join(' '));
else if(mode==='--merge') {
  const rows=rest.map(load);
  console.log(JSON.stringify({design,rows,summary:summarize(rows)},null,2));
} else if(mode==='--frozen') {
  const r=file('phase-profile-benchmark-results');
  assert.deepEqual(r.design,design); assert.deepEqual(r.summary,summarize(r.rows));
  console.log('PASS: profiled exact parity, disjoint phase accounting and all memoized states covered');
} else {
  assert.equal(rest.length,2);
  const r=test(mode,rest[0],Number(rest[1]));
  if(process.env.ORACLE_PROGRESS) console.error(r.seed,r.base.solverMs,r.profile.solverMs);
  console.log(JSON.stringify(r));
}
