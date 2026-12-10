import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluate } from './action-bellman.mjs';
import { makeDeepSolver } from './deep-paired-benchmark.mjs';
import { game } from './oracle-v2-policy-stack.mjs';

const load = name => JSON.parse(readFileSync(name));
const file = name => load(new URL('./' + name + '.json', import.meta.url));
const prior = file('oracle-v2-policy-stack-results');
const design = { nPerStratum: 12, cap: prior.design.cap, timeoutMs: prior.design.timeoutMs };
const changed = row => row.changes.both.mid || row.changes.both.scratch;
const frozen = [...prior.rows.filter(r => !changed(r)).slice(0, design.nPerStratum),
  ...prior.rows.filter(r => changed(r)).slice(0, design.nPerStratum)];
assert.equal(frozen.length, 2 * design.nPerStratum);
const key = p => JSON.stringify([p.scorecard, p.currentDice, p.rollsRemaining]);
function verify(positions) {
  const strata = {};
  for (const { p, native } of positions.values()) {
    const js = evaluate({ ...p, lookahead: 4 });
    assert.equal(js.status, 'EXACT');
    assert.equal(js.denominator, native.denominator);
    const values = out => Object.fromEntries(out.actions.map(a => [a.id, a.lower]));
    assert.deepEqual(values(native), values(js));
    const r = strata[p.turnsRemaining] ??= { positions: 0, actions: 0 };
    r.positions++; r.actions += native.actions.length;
  }
  return strata;
}
function sample(binary, i) {
  const archive = frozen[i], seed = archive.seed;
  const make = () => makeDeepSolver(binary, design.cap, design.timeoutMs);
  const sol = make(), fixtures = new Map();
  const nativeShort = p => {
    assert(p.turnsRemaining >= 1 && p.turnsRemaining <= 4);
    const id = key(p);
    if (!fixtures.has(id)) {
      const native = sol(p);
      assert.equal(native.status, 'EXACT');
      fixtures.set(id, { p, native });
    }
    return fixtures.get(id).native;
  };
  const time = short => {
    const start = performance.now(), r = game(seed, make(), short);
    return { r, ms: performance.now() - start };
  };
  const first = i % 2 ? 'native' : 'js';
  const [js, native] = i % 2 ? (() => { const n = time(nativeShort); return [time(), n]; })() :
    [time(), time(nativeShort)];
  assert.deepEqual(js.r, archive);
  assert.deepEqual(native.r, archive);
  return { seed, first, jsMs: js.ms, nativeMs: native.ms, result: native.r,
    checked: verify(fixtures) };
}
function summary(rows) {
  assert.equal(rows.length, frozen.length);
  const byTurns = {};
  let jsMs = 0, nativeMs = 0;
  for (const [i, row] of rows.entries()) {
    assert.equal(row.seed, frozen[i].seed);
    assert.deepEqual(row.result, frozen[i]);
    assert.equal(row.first, i % 2 ? 'native' : 'js');
    assert(row.jsMs > 0 && row.nativeMs > 0);
    jsMs += row.jsMs; nativeMs += row.nativeMs;
    for (const [t, checks] of Object.entries(row.checked)) {
      assert(Number(t) >= 1 && Number(t) <= 4 && checks.actions >= checks.positions && checks.positions > 0);
      const agg = byTurns[t] ??= { positions: 0, actions: 0 };
      agg.positions += checks.positions; agg.actions += checks.actions;
    }
  }
  return { byTurns, games: rows.length, jsMs, nativeMs, speedup: jsMs / nativeMs,
    nativeFaster: rows.filter(r => r.nativeMs < r.jsMs).length };
}
const [mode, ...rest] = process.argv.slice(2);
if (mode === '--offsets') console.log(frozen.map((_, i) => i).filter(i=>i%3===0).join(' '));
else if (mode === '--merge') {
  const rows = rest.flatMap(load);
  console.log(JSON.stringify({ design, rows, summary: summary(rows) }, null, 2));
} else if (mode === '--frozen') {
  const r = file('oracle-v2-short-tail-parity-results');
  assert.deepEqual(r.design, design); assert.deepEqual(r.summary, summary(r.rows));
  console.log('PASS: archived matched-game results and short-tail exact parity accounting');
} else {
  const i = Number(rest[0]);
  console.log(JSON.stringify([i, i+1, i+2].map(j=>sample(mode,j))));
}
