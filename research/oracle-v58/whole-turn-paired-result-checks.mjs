import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => JSON.parse(readFileSync(new URL('./' + file, import.meta.url)));
const r = read('whole-turn-paired-results.json');
assert.equal(r.games, 12);
assert.equal(r.seedBase, 601000);
assert.equal(r.stateCap, 100000);
assert.equal(r.timeoutMs, 12000);
assert.deepEqual(r.pairs.map(({ seed }) => seed), Array.from({ length: 12 }, (_, i) => 601000 + i));
for (const name of ['extended-paired-results.json','compact-paired-results.json','deep-paired-results.json',
  'rollout-one-shot-results.json','schedule-phase-results.json']) {
  const prior = read(name);
  if (Number.isInteger(prior.seedBase) && Number.isInteger(prior.games)) {
    assert(r.pairs.every(({ seed }) => seed < prior.seedBase || seed >= prior.seedBase + prior.games));
  }
  assert(r.pairs.every(({ seed }) => !(prior.pairs ?? []).some((p) => p.seed === seed)));
}
for (const pair of r.pairs) {
  for (const [arm, categories] of Object.entries(pair.byCategory)) {
    assert.equal(Object.values(categories).reduce((a,b)=>a+b,0), pair.scores[arm]);
  }
}
for (const [key,x] of Object.entries(r.comparisons)) {
  const [a,b] = key.split('_vs_');
  const d = r.pairs.map(({scores})=>scores[a]-scores[b]);
  assert.equal(d.reduce((n,v)=>n+v,0)/r.games, x.mean);
  assert.equal(d.filter((v)=>v>0).length,x.wins);
  assert.equal(d.filter((v)=>v===0).length,x.ties);
  assert.equal(d.filter((v)=>v<0).length,x.losses);
  assert(Math.abs(Object.values(x.realizedMeanDeltas).reduce((y,z)=>y+z,0)-x.mean)<1e-10);
}
for (const arm of ['firstRoll','wholeTurn']) {
  for (const n of [8,9,10]) {
    const row = r.deepRoutes[arm][n+':2'];
    assert.equal(row.exact + row.stateLimit + row.timeout, 12);
  }
  for (const phase of ['early','middle']) for (const key of ['decisions','scored','scratches','rerolls']) {
    assert.equal(r.phaseMetrics[arm][phase][key],r.phaseMetrics.v1[phase][key]);
  }
}
const counts = Object.values(r.planComparisons.wholeTurn);
for (const [pairKey,statsKey] of [['overridesAfterFirst','overrides'],['plansUsed','decisions']]) {
  const observed = r.pairs.reduce((s,p)=>s+p[pairKey],0);
  assert.equal(observed, counts.reduce((s,x)=>s+x[statsKey],0));
}
assert.deepEqual(r.planComparisons.firstRoll,{});
console.log('PASS: shared dice protocol, paired deltas, phase activity and exact-plan accounting');
