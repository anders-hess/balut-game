import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nativeProbe } from './native-tail-probe.mjs';

const load = name => JSON.parse(readFileSync(name));
const file = name => load(new URL('./' + name + '.json', import.meta.url));
const prior=file('thirteen-turn-holdout-retry-results');
const all=file('thirteen-turn-holdout-results').rows;
const pending=new Set(prior.rows.filter(r=>r.result.status==='STATE_LIMIT').map(r=>r.seed));
const roots=all.filter(r=>pending.has(r.seed));
const design = { seeds:roots.map(r=>r.seed), turns:13, cap:3000000, timeoutMs:120000, referenceTimeoutMs:480000 };
assert.equal(roots.length,8);
const score = (a,b) => a>b?a:b;
function verify(root,r,time) {
  assert(['STATE_LIMIT','TIMEOUT','SOLVED_INTEGER'].includes(r.status));
  assert(Number.isFinite(r.wallMs)&&r.wallMs>0);
  if(r.status!=='TIMEOUT')assert(Number.isSafeInteger(r.peakRSSKiB)&&r.peakRSSKiB>0);
  else assert(r.wallMs>=time);
  if(r.status!=='SOLVED_INTEGER') {assert(!r.actions);return null;}
  assert(r.states>prior.design.cap&&r.states<=design.cap);
  assert(r.solverMs>0&&r.solverMs<=r.wallMs);
  const denom=BigInt(r.denominator);
  assert.equal(denom,7776n**BigInt(3*(design.turns-1)+root.position.rollsRemaining));
  const q=Object.entries(r.actions).map(([a,b])=>[a,BigInt(b)]);
  const best=q.map(([,v])=>v).reduce(score);
  const v1=BigInt(r.actions[root.v1]);
  assert(best>=v1);
  return { best:q.filter(([,v])=>v===best).map(([id])=>id).sort(), regretBP:Number(best-v1)/Number(denom) };
}
function solve(binary, root, time) {
  const started=performance.now();
  const { actions,denominator,...r }=nativeProbe(binary,root.position,design.cap,time,
    {maxTurns:design.turns,researchFrontierStateCap:true});
  const wallMs=performance.now()-started;
  const result={...r,wallMs,...(!actions?{}:{ denominator:String(denominator),
    actions:Object.fromEntries(Object.entries(actions).map(([id,q])=>[id,String(q)])) })};
  verify(root,result,time);
  return result;
}
function compare(base,lattice,i){
  const root=roots[i],order=i%2?['lattice','base']:['base','lattice'];
  const r={seed:root.seed,order};
  for(const k of order)r[k]=solve(k==='base'?base:lattice,root,design.timeoutMs);
  return r;
}
function sameValues(a,b){
  for(const k of ['status','states','denominator','actions']) assert.deepEqual(a[k],b[k]);
}
function report(rows) {
  assert.equal(rows.length,roots.length);
  const counts=()=>({solved:0,capped:0,timeout:0,peakRSSKiB:0});
  const metrics={base:counts(),lattice:counts(),jointSolved:0,improvements:[]};
  for(const [i,root] of roots.entries()){
    const row=rows[i];
    assert.equal(row.seed,root.seed);
    assert.deepEqual(row.order,i%2?['lattice','base']:['base','lattice']);
    const checks={};
    for(const k of ['base','lattice']){
      const r=row[k];
      checks[k]=verify(root,r,design.timeoutMs);
      metrics[k][checks[k]?'solved':r.status==='TIMEOUT'?'timeout':'capped']++;
      if(r.peakRSSKiB)metrics[k].peakRSSKiB=Math.max(metrics[k].peakRSSKiB,r.peakRSSKiB);
    }
    if(checks.base&&checks.lattice){sameValues(row.base,row.lattice);++metrics.jointSolved;}
    const best=checks.lattice??checks.base;
    if(best?.regretBP>0)metrics.improvements.push({seed:root.seed,dice:root.position.currentDice,
      rollsRemaining:root.position.rollsRemaining,v1:root.v1,...best});
  }
  return metrics;
}
function frozen(){
  const r=file('thirteen-turn-budget-results');
  assert.deepEqual(r.design,design);
  assert.deepEqual(r.summary,report(r.rows));
  return r;
}
function winners(){
  return frozen().rows.filter(r=>r.lattice.actions||r.base.actions);
}
function reportReferences(rows){
  const selected=winners();
  assert.equal(rows.length,selected.length);
  let checked=0;
  for(const [i,row] of rows.entries()){
    const e=selected[i]; assert.equal(row.seed,e.seed);
    const root=roots.find(x=>x.seed===e.seed);
    verify(root,row.result,design.referenceTimeoutMs);
    sameValues(row.result,e.lattice.actions?e.lattice:e.base);
    checked+=Object.keys(row.result.actions).length;
  }
  return checked;
}
const [mode,...rest]=process.argv.slice(2);
if(mode==='--offsets')console.log(roots.map((_,i)=>i).join(' '));
else if(mode==='--merge'){
  const rows=rest.map(load);console.log(JSON.stringify({design,rows,summary:report(rows)},null,2));
} else if(mode==='--frozen'){
  frozen();console.log('PASS: identical resource caps, matched exact values and classified failures');
} else if(mode==='--reference-offsets')console.log(winners().map((_,i)=>i).join(' '));
else if(mode==='--reference'){
  const {seed}=winners()[Number(rest[1])];
  const result=solve(rest[0],roots.find(r=>r.seed===seed),design.referenceTimeoutMs);
  if(process.env.ORACLE_PROGRESS)console.error(seed,result.status,result.peakRSSKiB);
  console.log(JSON.stringify({seed,result}));
} else if(mode==='--reference-merge'){
  const rows=rest.map(load);console.log(JSON.stringify({rows,verifiedActions:reportReferences(rows)},null,2));
} else if(mode==='--reference-frozen'){
  const r=file('thirteen-turn-budget-reference-results');
  assert.equal(r.verifiedActions,reportReferences(r.rows));
  console.log('PASS: all newly solved numerators agree with fixed-width direct enumeration');
} else {
  assert.equal(rest.length,2);
  const r=compare(mode,rest[0],Number(rest[1]));
  if(process.env.ORACLE_PROGRESS)console.error(r.seed,r.base.status,r.lattice.status,r.base.wallMs,r.lattice.wallMs);
  console.log(JSON.stringify(r));
}
