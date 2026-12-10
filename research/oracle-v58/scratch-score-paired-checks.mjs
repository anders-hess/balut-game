import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fairRollStream, play } from './paired-benchmark.mjs';
import { DESIGN, makeFrozenScratchPolicy, mergeScratchBatches } from './scratch-score-paired.mjs';

const stream = fairRollStream(640009), v1 = play(stream,'v1');
const common = () => ({status:'SKIPPED'});
const policy = makeFrozenScratchPolicy();
const test = play(stream,'exact-tail',v1.trace,7,common,undefined,policy.choose,{scratchToPositive:true});
const changed = policy.diagnostic().tests.filter(t=>t.switched);
assert(changed.length>0, 'known positive route exercises the full play callback');
const first=changed[0], turn=28-first.turnsRemaining;
assert.deepEqual(test.trace.slice(0,turn),v1.trace.slice(0,turn));
assert.deepEqual(test.trace[turn].slice(0,2),v1.trace[turn].slice(0,2));
assert.equal(v1.trace[turn][2].id,first.baseline);
assert.equal(test.trace[turn][2].id,first.nominee);
assert.throws(()=>play(stream,'exact-tail',v1.trace,6,common,undefined,policy.choose,{scratchToPositive:true}));

const synthetic = Array.from({length:DESIGN.games},(_,i)=>({ seed:DESIGN.seedBase+i,
  scores:{v1:9,tail7:10,gate:10}, diagnostic:{tests:[]} }));
const makeBatch = pairs => ({ pairs, phaseMetrics:{v1:{},tail7:{},gate:{}}, deepRoutes:{tail7:{},gate:{}} });
const merged = mergeScratchBatches([makeBatch(synthetic.slice(8)),makeBatch(synthetic.slice(0,8))],1);
assert.deepEqual(merged.pairs,synthetic);
assert.equal(merged.comparisons.gate_vs_tail7.mean,0);
assert.equal(merged.comparisons.triggered_only,null);
assert.throws(()=>mergeScratchBatches([makeBatch(synthetic),makeBatch(synthetic.slice(0,1))],1));

if(process.argv.includes('--frozen')){
  const r=JSON.parse(readFileSync(new URL('./scratch-score-paired-results.json',import.meta.url)));
  assert.deepEqual(r.design,DESIGN);
  assert.equal(r.games,DESIGN.games);
  assert.deepEqual(r.pairs.map(p=>p.seed),Array.from({length:DESIGN.games},(_,i)=>DESIGN.seedBase+i));
  for (const p of r.pairs){
    const ts=p.diagnostic.tests;
    assert(ts.length<=p.diagnostic.eligible && p.diagnostic.eligible<=3);
    assert.deepEqual(ts.map(x=>x.turnsRemaining),[...new Set(ts.map(x=>x.turnsRemaining))].sort((a,b)=>b-a));
    for (const t of ts){
      assert([8,9,10].includes(t.turnsRemaining));
      assert(t.baseline.startsWith('score:')&&t.baseline.endsWith(':0'));
      assert(t.nominee.startsWith('score:')&&!t.nominee.endsWith(':0'));
    }
    if(!ts.some(t=>t.switched)&&!p.jointFailures) assert.equal(p.scores.gate,p.scores.tail7);
    for(const arm of ['v1','tail7','gate']) assert.equal(Object.values(p.byCategory[arm]).reduce((a,b)=>a+b,0),p.scores[arm]);
  }
  assert.deepEqual(r.phaseMetrics.tail7.early,r.phaseMetrics.gate.early);
  assert.deepEqual(r.phaseMetrics.tail7.middle,r.phaseMetrics.gate.middle);
  function check(t,rs,a,b){
    if (!rs.length) return assert.equal(t,null);
    const ds=rs.map(p=>p.scores[a]-p.scores[b]);
    assert.equal(ds.reduce((a,b)=>a+b,0)/rs.length,t.mean);
    assert.equal(ds.filter(v=>v>0).length,t.wins);
    assert.equal(ds.filter(v=>v<0).length,t.losses);
    assert.equal(ds.filter(v=>v===0).length,t.ties);
  }
  const triggered=r.pairs.filter(p=>p.diagnostic.tests.some(t=>t.switched));
  assert.equal(r.triggeredGames,triggered.length);
  check(r.comparisons.gate_vs_tail7,r.pairs,'gate','tail7');
  check(r.comparisons.gate_vs_v1,r.pairs,'gate','v1');
  check(r.comparisons.tail7_vs_v1,r.pairs,'tail7','v1');
  check(r.comparisons.triggered_only,triggered,'gate','tail7');
}
console.log('PASS: scratch-only callback, correct first divergence, matched controls and paired totals');
