import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nativeProbe } from './native-tail-probe.mjs';

const load = name => JSON.parse(readFileSync(name));
const file = name => load(new URL('./' + name + '.json', import.meta.url));
const before12=file('twelve-turn-holdout-results').rows.filter(x=>x.result.actions);
const initial=file('thirteen-turn-holdout-results').rows;
const retry=file('thirteen-turn-holdout-retry-results').rows;
const withRetry=new Map(retry.map(x=>[x.seed,x.result]));
const before13=initial.map(r=>({...r,result:withRetry.get(r.seed) ?? r.result})).filter(x=>x.result.actions);
const cases=[...before12.filter((_,i)=>i%5===0),...before13];
const design={ cases:cases.map(x=>x.seed), cap12:1500000, cap13:2000000, timeoutMs:180000 };
function inspect(row,r) {
  assert.equal(r.status,'SOLVED_INTEGER');
  for(const field of ['states','denominator','actions']) assert.deepEqual(r[field],row.result[field]);
  assert(Number.isFinite(r.solverMs)&&r.solverMs>0);
}
function measure(binary,row) {
  const turns=row.position.turnsRemaining;
  const { actions,denominator,...m }=nativeProbe(binary,row.position,turns===12?design.cap12:design.cap13,
    design.timeoutMs,{maxTurns:turns,researchLargeStateCap:true});
  assert(actions);
  const r={...m,denominator:String(denominator),
    actions:Object.fromEntries(Object.entries(actions).map(([id,q])=>[id,String(q)]))};
  inspect(row,r);
  return r;
}
function test(bins,i) {
  const row=cases[i],order=i%2?['lattice','base']:['base','lattice'];
  const r={seed:row.seed, order};
  for(const name of order) r[name]=measure(bins[name],row);
  r.checked=measure(bins.checked,row);
  return r;
}
function summarize(rows) {
  assert.equal(rows.length,cases.length);
  const totals={states:0,actions:0,baseMs:0,latticeMs:0,checkedMs:0,latticeFaster:0,groups:{}};
  for(const [i,row] of cases.entries()) {
    const r=rows[i], turns=row.position.turnsRemaining;
    assert.equal(r.seed,row.seed);
    assert.deepEqual(r.order,i%2?['lattice','base']:['base','lattice']);
    for(const k of ['base','lattice','checked']) inspect(row,r[k]);
    const g=totals.groups[turns] ??= { n:0,baseMs:0,latticeMs:0 };
    ++g.n;
    for(const k of ['base','lattice']) g[k+'Ms']+=r[k].solverMs;
    totals.states+=r.base.states;
    totals.actions+=Object.keys(r.base.actions).length;
    for(const k of ['base','lattice','checked']) totals[k+'Ms']+=r[k].solverMs;
    totals.latticeFaster+=Number(r.lattice.solverMs<r.base.solverMs);
  }
  totals.speedup=totals.baseMs/totals.latticeMs;
  for(const g of Object.values(totals.groups)) g.speedup=g.baseMs/g.latticeMs;
  return totals;
}
const [mode, ...rest] = process.argv.slice(2);
if(mode==='--offsets') console.log(cases.map((_,i)=>i).join(' '));
else if(mode==='--merge') {
  const rows=rest.map(load);
  console.log(JSON.stringify({design,rows,summary:summarize(rows)},null,2));
} else if(mode==='--frozen') {
  const r=file('hold-max-lattice-benchmark-results');
  assert.deepEqual(r.design,design); assert.deepEqual(r.summary,summarize(r.rows));
  console.log('PASS: lattice, checked and original legal-hold scans preserve all frozen exact values and state counts');
} else {
  assert.equal(rest.length,3);
  const r=test({base:mode,lattice:rest[0],checked:rest[1]},Number(rest[2]));
  if(process.env.ORACLE_PROGRESS) console.error(r.seed,r.base.solverMs,r.lattice.solverMs,r.checked.solverMs);
  console.log(JSON.stringify(r));
}
