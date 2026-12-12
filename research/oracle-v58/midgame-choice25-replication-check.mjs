import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {summarize} from './paired-benchmark.mjs';

const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)));
const samples=[read('./midgame-choice25-three-games-results.json'),read('./midgame-choice25-three-replication-results.json')];
const unroll=x=>{
  const {cfg,rows}=x;
  assert.equal(rows.length,x.triggered);
  const bySeed=new Map(rows.map(r=>[r.seed,r]));
  assert.equal(bySeed.size,rows.length);
  assert.equal(rows.reduce((s,r)=>s+r.decisions,0),x.exactDecisions);
  assert.equal(rows.reduce((s,r)=>s+r.changes.length,0),x.changes);
  for(const r of rows){
    assert(r.seed>=cfg.seed&&r.seed<cfg.seed+cfg.games);
    assert(r.decisions>=14&&r.decisions<=42);
    assert(r.changes.every(c=>c.turns>=cfg.minTurns&&c.turns<=cfg.maxTurns&&c.dice.reduce((a,b)=>a+b,0)===25&&
      (c.v1==='score:fives:15'||c.v1==='score:sixes:18')));
  }
  const whole=Array.from({length:cfg.games},(_,i)=>{
    const r=bySeed.get(cfg.seed+i);return r?[r.patched-r.base,Number(BigInt(r.boundary))/Number(7776n**21n)]:[0,0];
  });
  const stat=j=>({...summarize(whole.map(p=>p[j])),wins:whole.filter(p=>p[j]>0).length,
    losses:whole.filter(p=>p[j]<0).length});
  for(const [j,key] of ['realized','expectedAtTail'].entries()){
    const s=stat(j);assert.deepEqual(s.approx95,x[key].whole.approx95);
    assert.equal(s.mean,x[key].whole.mean);
    assert.equal(s.wins,x[key].wins);assert.equal(s.losses,x[key].losses);
  }
  return whole;
};
assert(samples[0].cfg.seed+samples[0].cfg.games<=samples[1].cfg.seed);
const rows=samples.flatMap(unroll);
const agg=j=>({...summarize(rows.map(r=>r[j])),wins:rows.filter(r=>r[j]>0).length,losses:rows.filter(r=>r[j]<0).length});
console.log(JSON.stringify({cohorts:samples.map(({cfg,triggered,realized,expectedAtTail})=>({cfg,triggered,realized,expectedAtTail})),
  pooled:{games:rows.length,realized:agg(0),expectedAtTail:agg(1)}},null,2));
