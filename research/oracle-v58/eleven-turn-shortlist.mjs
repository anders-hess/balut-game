import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { recommend } from '../../src/logic/oracle/index.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { collectEarlierRoots } from './earlier-last-hold.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { actionId } from './rollout-screen.mjs';

const design = Object.freeze({ seedStart: 760000, count: 12, turnsRemaining: 11,
  rollsRemaining: 1, cap: 500000, timeoutMs: 60000, slateSizes: [1, 3] });
const load = path => JSON.parse(readFileSync(path));
const roots = collectEarlierRoots('eleven-last-reroll', design.seedStart, design.turnsRemaining, design.count);

function slates({ position, v1 }) {
  const ui = recommend(position).actions.map(actionId);
  assert.equal(ui[0], v1);
  const a = evaluateFeasibleSchedule({ ...position, adaptiveTurns: 1 }).actions.map(x => x.id);
  const b = evaluateFeasibleSchedule({ ...position, adaptiveTurns: 2 }).actions.map(x => x.id);
  assert.deepEqual(a.slice().sort(), b.slice().sort());
  assert.equal(new Set(a).size, a.length);
  const high = actionId({ type: 'REROLL', held: position.currentDice.slice().sort((x, y) => y - x).slice(0, 4) });
  return { v1: ui, one: a, two: b, highFour: [high] };
}

function assess({ v1, slates: sets, exact }) {
  const { actions: values, denominator } = exact;
  const actions = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, BigInt(v)]));
  const best = Object.values(actions).reduce((a, b) => a > b ? a : b);
  assert.equal(typeof actions[v1], 'bigint');
  const gain = ids => ids.map(id => {
    assert.equal(typeof actions[id], 'bigint', id);
    return actions[id] - actions[v1];
  }).reduce((a, b) => a > b ? a : b);
  const convert = n => Number(n) / Number(denominator);
  return { v1RegretBP: convert(best - actions[v1]),
    optimal: Object.keys(actions).filter(k => actions[k] === best).sort(),
    slates: Object.fromEntries(Object.entries(sets).map(([name, ids]) => {
      assert(ids.length && new Set(ids).size === ids.length);
      const keepV1 = size => [v1, ...ids.filter(id => id !== v1).slice(0, size)];
      return [name, { blindTopGainBP: convert(gain(ids.slice(0, 1))),
        gainWithV1: design.slateSizes.map(k => convert(gain(keepV1(k)))) }];
    })) };
}

function summarize(rows) {
  const solved = rows.filter(r => r.assessment);
  return { total: rows.length, solved: solved.length,
    v1Suboptimal: solved.filter(r => r.assessment.v1RegretBP > 0).length,
    totalAvailableGainBP: solved.reduce((s, r) => s + r.assessment.v1RegretBP, 0),
    slates: Object.fromEntries(Object.keys(rows[0].slates).map(name => {
      const stats = solved.map(r => r.assessment.slates[name]);
      return [name, { blindLosses: stats.filter(x => x.blindTopGainBP < 0).length,
        blindSumBP: stats.reduce((s, x) => s + x.blindTopGainBP, 0),
        shortlistGains: design.slateSizes.map((_, i) => stats.filter(x => x.gainWithV1[i] > 0).length),
        shortlistSumBP: design.slateSizes.map((_, i) => stats.reduce((s, x) => s + x.gainWithV1[i], 0)) }];
    })) };
}

function check(rows, recheckSlates = false) {
  assert.deepEqual(rows.map(({ seed, position, phase, v1 }) => ({ seed, position, phase, v1 })),
    roots.map(({ seed, position, phase, v1 }) => ({ seed, position, phase, v1 })));
  for (const [i, r] of rows.entries()) {
    if (recheckSlates) assert.deepEqual(r.slates, slates(roots[i]));
    if (r.exact.status === 'SOLVED_INTEGER') {
      assert.equal(BigInt(r.exact.denominator), 7776n ** 31n);
      assert(r.exact.states > 0 && r.exact.states <= design.cap);
      assert.deepEqual(Object.keys(r.exact.actions).sort(), r.slates.one.slice().sort());
      assert.deepEqual(r.assessment, assess(r));
    } else {
      assert(['STATE_LIMIT', 'TIMEOUT'].includes(r.exact.status));
      assert(!r.exact.actions && !r.assessment);
    }
  }
}

const [mode, ...rest] = process.argv.slice(2);
if (mode === '--frozen') {
  const report = load(new URL('./eleven-turn-shortlist-results.json', import.meta.url));
  assert.deepEqual(report.design, design);
  check(report.rows, true);
  assert.deepEqual(report.summary, summarize(report.rows));
  console.log('PASS: independently rebuilt slates, legal exact labels, and capture accounting');
} else if (mode === '--retry' || mode === '--retry-merge' || mode === '--retry-frozen') {
  const prior = load(new URL('./eleven-turn-shortlist-results.json', import.meta.url));
  assert.deepEqual(prior.design, design);
  check(prior.rows);
  const retryBudget = { cap: 1000000, timeoutMs: 120000 };
  const pending = prior.rows.filter(r => !r.assessment);
  const combined = adds => {
    assert.deepEqual(adds.map(r => r.seed), pending.map(r => r.seed));
    const updated = prior.rows.map(root => {
      const add = adds.find(r => r.seed === root.seed);
      if (!add) return root;
      assert(!root.assessment);
      const { exact, assessment } = add;
      if (exact.status === 'SOLVED_INTEGER') {
        assert(exact.states > design.cap && exact.states <= retryBudget.cap);
        assert.equal(BigInt(exact.denominator), 7776n ** 31n);
        assert.deepEqual(Object.keys(exact.actions).sort(), root.slates.one.slice().sort());
        assert.deepEqual(assessment, assess({ ...root, exact }));
      } else {
        assert(['STATE_LIMIT', 'TIMEOUT'].includes(exact.status));
        assert(!exact.actions && !assessment);
      }
      return { ...root, exact, assessment };
    });
    return summarize(updated);
  };
  if (mode === '--retry-merge') {
    const rows = rest.flatMap(load);
    console.log(JSON.stringify({ retryBudget, rows, summary: combined(rows) }, null, 2));
  } else if (mode === '--retry-frozen') {
    const report = load(new URL('./eleven-turn-shortlist-retry-results.json', import.meta.url));
    assert.deepEqual(report.retryBudget, retryBudget);
    assert.deepEqual(report.summary, combined(report.rows));
    console.log('PASS: capped cohort only, frozen shortlist ranking, exact labels and combined summary');
  } else {
    const [binary, ...indices] = rest;
    const rows = indices.map(Number).map(i => {
      const root = pending[i];
      const { actions, denominator, ...meta } = nativeProbe(binary, root.position,
        retryBudget.cap, retryBudget.timeoutMs, { maxTurns: design.turnsRemaining });
      const exact = actions ? { ...meta, denominator: String(denominator),
        actions: Object.fromEntries(Object.entries(actions).map(([k, v]) => [k, String(v)])) } : meta;
      const assessment = actions ? assess({ ...root, exact }) : undefined;
      if (process.env.ORACLE_PROGRESS) console.error(root.seed, exact.status, assessment?.v1RegretBP);
      return { seed: root.seed, exact, assessment };
    });
    console.log(JSON.stringify(rows));
  }
} else if (mode === '--controls') {
  const prior = load(new URL('./eleven-turn-reroll-frontier-results.json', import.meta.url));
  const retries = load(new URL('./eleven-turn-reroll-budget-results.json', import.meta.url));
  const rows = retries.rows.filter(r => r.retry.regretBP > 0).map(r => {
    const root = prior.rows.find(x => x.seed === r.seed);
    const candidates = slates(root);
    return { seed: r.seed, ...assess({ ...root, slates: candidates, exact: r.retry }) };
  });
  assert.equal(rows.length, 2);
  assert(rows.every(r => r.v1RegretBP > 0 && r.optimal.length > 0));
  console.log(JSON.stringify({ diagnosticOnly: true, rows }, null, 2));
} else if (mode === '--merge') {
  const rows = rest.flatMap(load);
  check(rows);
  console.log(JSON.stringify({ design, rows, summary: summarize(rows) }, null, 2));
} else {
  assert(rest.length > 0);
  const rows = rest.map(Number).map(i => {
    const root = roots[i], candidates = slates(root);
    const { actions, denominator, ...meta } = nativeProbe(mode, root.position,
      design.cap, design.timeoutMs, { maxTurns: design.turnsRemaining });
    const exact = actions ? { ...meta, denominator: String(denominator),
      actions: Object.fromEntries(Object.entries(actions).map(([k, v]) => [k, String(v)])) } : meta;
    const row = { ...root, slates: candidates, exact };
    if (actions) row.assessment = assess(row);
    if (process.env.ORACLE_PROGRESS) console.error(root.seed, exact.status, row.assessment?.v1RegretBP);
    return row;
  });
  console.log(JSON.stringify(rows));
}
