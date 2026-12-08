import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { accept } from './midgame-boundary-confirm.mjs';
import { summarize } from './paired-benchmark.mjs';

const load=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const fields=['paths','tailTurns','scoreMinBP','cap','timeoutMs','stride'];
const effects=['v1','four','union','unionMinusV1'];
const scores=values=>({...summarize(values),
  signs:[1,0,-1].map(s=>values.filter(x=>Math.sign(x)===s).length)});
function check(cohort){
  const {design,summary,fixtureCoverage,nominatedRows}=cohort;
  const {firstSeed,tags}=fixtureCoverage;
  assert.equal(firstSeed,design.seed);
  assert.equal(tags.length,design.games);
  assert.match(tags,/^[-EN]+$/);
  assert.equal([...tags].filter(c=>c!=='-').length,summary.eligible);
  const nominated=[...tags].flatMap((c,i)=>c==='N'?[firstSeed+i]:[]);
  assert.deepEqual(nominatedRows.map(r=>r.seed),nominated);
  assert.equal(nominated.length,summary.nominated);
  const seen=new Map(nominatedRows.map(r=>{
    assert(r.eligible&&r.selected);
    assert.deepEqual([r.v1,r.four,r.union],
      [accept(r.initial.v1),accept(r.initial.exact),r.v1||r.four]);
    assert.equal(Boolean(r.result),r.union);
    const diff=r.result?r.result.switchedBP-r.result.baseBP:0;
    assert(Number.isInteger(diff));
    return [r.seed,{v1:r.v1?diff:0,four:r.four?diff:0,union:r.union?diff:0,unionMinusV1:r.union&&!r.v1?diff:0}];
  }));
  const cases=Array.from(tags,(_,i)=>seen.get(firstSeed+i)??Object.fromEntries(effects.map(k=>[k,0])));
  for(const k of effects){
    const checks=scores(cases.map(r=>r[k]));
    const {switched,additional,...expected}=summary[k];
    assert.deepEqual(checks,expected);
    assert.equal(switched??additional,nominatedRows.filter(r=>k==='unionMinusV1'?r.union&&!r.v1:r[k]).length);
  }
  return cases;
}
const a=load('midgame-boundary-full-games');
const b=load('midgame-boundary-full-games-replication');
for(const k of fields)assert.equal(a.design[k],b.design[k]);
assert(a.design.seed+a.design.games<b.design.seed);
assert(a.design.screenSeed+a.design.games*a.design.stride<b.design.seed);
assert(b.design.seed+b.design.games<b.design.screenSeed);
const cases=[...check(a),...check(b)];
const effectsCombined=Object.fromEntries(effects.map(k=>{
  const xs=cases.map(r=>r[k]);
  const sum=xs.reduce((s,n)=>s+n,0);
  return [k,{...scores(xs),rawTotalDifferenceBP:sum,
    withoutHighestGameBP:(sum-Math.max(...xs))/(xs.length-1),
    withoutLowestGameBP:(sum-Math.min(...xs))/(xs.length-1)}];
}));
console.log(JSON.stringify({games:cases.length,effects:effectsCombined},null,2));
