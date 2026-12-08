import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nativeProbe } from './native-tail-probe.mjs';

const load = name => JSON.parse(readFileSync(name));
const file = name => load(new URL('./' + name + '.json', import.meta.url));
const fourteen = file('fourteen-turn-holdout-results').rows;
const fifteen = file('fifteen-turn-holdout-results').rows;
const stages = [0,1,2];
const roots = [
  ...stages.map(stage => fourteen.filter(r => r.result.actions && r.position.rollsRemaining === stage)
    .sort((a,b) => a.result.states - b.result.states)[0]),
  ...stages.map(stage => fifteen.find(r => r.position.rollsRemaining === stage))
];
assert(roots.every(Boolean));
const cap = 3000000, timeoutMs = 120000;
function run(binary, r) {
  const { actions, denominator, ...meta } = nativeProbe(binary, r.position, cap, timeoutMs,
    { maxTurns:15, researchFrontierStateCap:true });
  if (!actions) return meta;
  return { ...meta, denominator:String(denominator),
    actions:Object.fromEntries(Object.entries(actions).map(([id,q]) => [id, String(q)])) };
}
function inspect(rows) {
  assert.equal(rows.length, roots.length);
  let checkedActions = 0, statesBase = 0, statesLattice = 0, newlySolved = 0;
  let baseMs = 0, latticeMs = 0;
  for (const [i,row] of rows.entries()) {
    const { seed, rollsRemaining, turns, base, lattice } = row, root = roots[i];
    assert.equal(seed, root.seed);
    assert.equal(turns, root.position.turnsRemaining);
    assert.equal(rollsRemaining, root.position.rollsRemaining);
    for (const q of [base,lattice]) {
      assert(['STATE_LIMIT','TIMEOUT','SOLVED_INTEGER'].includes(q.status));
      if (q.status !== 'TIMEOUT') assert(q.peakRSSKiB > 0);
      assert.equal(Boolean(q.actions),q.status === 'SOLVED_INTEGER');
    }
    if (turns === 14) {
      for (const q of [base,lattice].filter(value=>value.actions)) {
        assert.deepEqual(q.actions,root.result.actions);
        assert.equal(q.denominator,root.result.denominator);
      }
      if (base.actions) assert.equal(base.states,root.result.states);
    }
    if (!base.actions || !lattice.actions) {
      newlySolved += Number(turns === 15 && !base.actions && Boolean(lattice.actions));
      continue;
    }
    assert.deepEqual(lattice.actions,base.actions);
    assert.equal(lattice.denominator,base.denominator);
    assert(lattice.states <= base.states);
    checkedActions += Object.keys(base.actions).length;
    statesBase += base.states;
    statesLattice += lattice.states;
    baseMs += base.solverMs;
    latticeMs += lattice.solverMs;
  }
  return { checkedActions, statesBase, statesLattice, baseMs, latticeMs, newlySolved };
}
const [mode,...args] = process.argv.slice(2);
if (mode === '--offsets') console.log(roots.map((_,i)=>i).join(' '));
else if (mode === '--merge') {
  const rows = args.map(load);
  console.log(JSON.stringify({ cap, timeoutMs, rows, summary:inspect(rows) },null,2));
} else if (mode === '--frozen') {
  const name = args[0] ?? 'bonus-score-lattice-results';
  assert(['bonus-score-lattice-results','bonus-attainable-sum-results'].includes(name));
  const r = file(name);
  assert.equal(r.cap,cap); assert.equal(r.timeoutMs,timeoutMs);
  assert.deepEqual(r.summary,inspect(r.rows));
  console.log('PASS: archived exact values and frontier outcomes');
} else {
  const i = Number(args[1]), r = roots[i];
  let base, lattice;
  // Alternate which binary runs first to limit order bias.
  const probed = (binary,name) => {
    const value = run(binary,r);
    if (process.env.ORACLE_PROGRESS) console.error(r.seed,name,value.status,value.states??'');
    return value;
  };
  if (i%2===0) { base=probed(args[0],'base'); lattice=probed(mode,'lattice'); }
  else { lattice=probed(mode,'lattice'); base=probed(args[0],'base'); }
  console.log(JSON.stringify({ seed:r.seed, turns:r.position.turnsRemaining,
    rollsRemaining:r.position.rollsRemaining, base,lattice }));
}
