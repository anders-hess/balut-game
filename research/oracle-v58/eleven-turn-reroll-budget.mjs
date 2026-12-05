import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nativeProbe } from './native-tail-probe.mjs';

const load = path => JSON.parse(readFileSync(path));
const prior = load(new URL('./eleven-turn-reroll-frontier-results.json', import.meta.url));
const budget = { cap: 500000, timeoutMs: 60000 };
// Frozen previously unresolved cohort plus a solved nonconstant control.
const cohort = prior.rows.filter(r => !r.lattice.actions || r.seed === 751001);
const run = (binary, root) => {
  const temp = mkdtempSync(join(tmpdir(), 'oracle-rss-'));
  const rss = join(temp, 'peak');
  process.env.ORACLE_RSS_FILE = rss;
  try {
    const { actions, denominator, ...meta } = nativeProbe(binary, root.position,
      budget.cap, budget.timeoutMs, { maxTurns: 11 });
    const peakRssKiB = existsSync(rss) ? Number(readFileSync(rss, 'utf8')) : null;
    if (meta.status !== 'TIMEOUT') assert(Number.isInteger(peakRssKiB) && peakRssKiB > 0);
    if (!actions) return { ...meta, peakRssKiB };
    const best = Object.values(actions).reduce((a, b) => a > b ? a : b);
    assert.equal(typeof actions[root.v1], 'bigint');
    return { ...meta, peakRssKiB, denominator: String(denominator),
      actions: Object.fromEntries(Object.entries(actions).map(([k, v]) => [k, String(v)])),
      best: Object.keys(actions).filter(k => actions[k] === best).sort(),
      regretBP: Number(best - actions[root.v1]) / Number(denominator) };
  } finally {
    delete process.env.ORACLE_RSS_FILE;
    rmSync(temp, { recursive: true, force: true });
  }
};
function check(rows) {
  assert.deepEqual(rows.map(r => r.seed), cohort.map(r => r.seed));
  for (const [i, row] of rows.entries()) {
    const root = cohort[i];
    assert.equal(row.rollsRemaining, root.position.rollsRemaining);
    const x = row.retry;
    assert.equal(row.priorStatus, root.lattice.status);
    if (x.status === 'SOLVED_INTEGER') {
      assert.equal(BigInt(x.denominator), 7776n ** BigInt(30 + row.rollsRemaining));
      assert(x.states > 0 && x.states <= budget.cap);
      const scores = Object.entries(x.actions).map(([k, v]) => [k, BigInt(v)]);
      const best = scores.reduce((a, [,b]) => a > b ? a : b, scores[0][1]);
      assert.deepEqual(x.best, scores.filter(([,v]) => v === best).map(([k]) => k).sort());
      assert.equal(x.regretBP, Number(best - BigInt(x.actions[root.v1])) / Number(x.denominator));
      if (root.lattice.actions) {
        assert.deepEqual(x.actions, root.lattice.actions);
        assert.equal(x.states, root.lattice.states);
      } else {
        assert(x.states > prior.design.budget.cap, 'retry used fewer states than the prior cap');
      }
    } else {
      assert(!root.lattice.actions && !x.actions && !x.denominator);
      assert(['TIMEOUT', 'STATE_LIMIT'].includes(x.status));
    }
    if (x.status !== 'TIMEOUT') assert(Number.isInteger(x.peakRssKiB) && x.peakRssKiB > 0);
  }
}
const [mode, ...rest] = process.argv.slice(2);
if (mode === '--frozen') {
  const report = load(new URL('./eleven-turn-reroll-budget-results.json', import.meta.url));
  assert.deepEqual(report.budget, budget);
  check(report.rows);
  console.log('PASS: cohort, known exact parity, resource and regret accounting');
} else if (mode === '--reference') {
  const [binary, reportPath] = rest;
  const report = load(reportPath);
  check(report.rows);
  const rows = report.rows.filter(r => r.retry.regretBP > 0);
  assert(rows.length > 0);
  const parity = rows.map(r => {
    const root = cohort.find(x => x.seed === r.seed);
    const ref = run(binary, root);
    assert.equal(ref.status, 'SOLVED_INTEGER');
    for (const k of ['actions', 'denominator', 'states', 'best', 'regretBP']) {
      assert.deepEqual(ref[k], r.retry[k], `reference mismatch in ${k} at seed ${r.seed}`);
    }
    return { seed: r.seed, actionCount: Object.keys(ref.actions).length, states: ref.states,
      solverMs: ref.solverMs, peakRssKiB: ref.peakRssKiB };
  });
  console.log(JSON.stringify({ budget, parity }, null, 2));
} else if (mode === '--merge') {
  const rows = rest.flatMap(load);
  check(rows);
  console.log(JSON.stringify({ budget, rows }, null, 2));
} else {
  assert(rest.length > 0);
  const rows = rest.map(Number).map(i => {
    const root = cohort[i];
    const retry = run(mode, root);
    if (process.env.ORACLE_PROGRESS) console.error(root.seed, retry.status, retry.states,
      retry.peakRssKiB, retry.regretBP);
    return { seed: root.seed, rollsRemaining: root.position.rollsRemaining,
      priorStatus: root.lattice.status, retry };
  });
  console.log(JSON.stringify(rows));
}
