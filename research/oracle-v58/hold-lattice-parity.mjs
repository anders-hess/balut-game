import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nativeProbe } from './native-tail-probe.mjs';
const load=f=>JSON.parse(readFileSync(new URL(f,import.meta.url)));
const edge=load('./eleven-turn-frontier-results.json').rows.find(r=>r.seed===740007);
const hold=load('./last-hold-holdout-results.json').rows[0];
assert(edge&&hold);
const [ref,opt]=process.argv.slice(2);
assert(ref&&opt);
const cases=[
  {seed:edge.seed,position:edge.position,cap:250000,timeoutMs:45000},
  ...[1,2].map(rollsRemaining=>({seed:hold.seed,position:{...hold.position,rollsRemaining},cap:250000,timeoutMs:45000})),
];
const results=cases.map(({seed,position,cap,timeoutMs})=>{
  const a=nativeProbe(ref,position,cap,timeoutMs,{maxTurns:11});
  const b=nativeProbe(opt,position,cap,timeoutMs,{maxTurns:11});
  assert.equal(a.status,'SOLVED_INTEGER');
  assert.equal(b.status,a.status);
  assert.equal(a.denominator,b.denominator);
  assert.equal(a.states,b.states);
  assert.deepEqual(a.actions,b.actions);
  return {seed,turnsRemaining:position.turnsRemaining,rollsRemaining:position.rollsRemaining,
    cap,timeoutMs,states:a.states,actions:Object.keys(a.actions).length};
});
console.log(JSON.stringify({results},null,2));
