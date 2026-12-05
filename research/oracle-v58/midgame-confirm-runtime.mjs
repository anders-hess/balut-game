import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { accept } from './midgame-score-confirm.mjs';
import { fairRollStream, summarize } from './paired-benchmark.mjs';
import { suffixScore } from './rollout-screen.mjs';
import { compare } from './threshold-opportunity-cost.mjs';
import { collect, screen } from './whole-board-score-gate.mjs';

// Selection needs the total only; retain compare() for diagnostic attribution.
export function compareTotals(root, start, n, guide = fastV1Guide) {
  const values = [];
  for (let i = 0; i < n; i++) {
    const dice = fairRollStream(start + i);
    const a = suffixScore(root.position, root.a.action, dice, guide);
    const b = suffixScore(root.position, root.b.action, dice, guide);
    values.push(b - a);
  }
  return { total: summarize(values), n };
}

const report = JSON.parse(readFileSync(new URL('./midgame-confirm-exact-games-results.json', import.meta.url)));
const repeats = 7;

function stats(xs) {
  const sorted = [...xs].sort((a, b) => a - b);
  const p = q => sorted[Math.ceil(sorted.length * q) - 1];
  return { n: xs.length, min: sorted[0], median: p(0.5), p90: p(0.9), max: sorted.at(-1) };
}

function measure(f, samples) {
  const start = performance.now();
  const result = f();
  samples?.push(performance.now() - start);
  return result;
}

function profile() {
  const { design, rows } = report;
  const bySeed = new Map(rows.map(row => [row.seed, row]));
  const cases = { accepted: [], rejected: [], noNomination: [] };
  for (let i = 0; i < design.games && Object.values(cases).some(xs => xs.length < 5); i++) {
    const archive = bySeed.get(design.seed + i);
    const group = archive ? (archive.chosen ? 'accepted' : 'rejected') : 'noNomination';
    if (cases[group].length === 5) continue;
    const [root] = collect('middle', i, 1, design.seed);
    if (!root) { assert(!archive); continue; }
    cases[group].push({ root, archive, screenMs: [], referenceMs: [], totalsMs: [] });
  }
  const warm = [compare, compareTotals];
  const cold = {};
  for (const [group, fixtures] of Object.entries(cases)) {
    assert.equal(fixtures.length, 5);
    for (const row of fixtures) {
      const { root, archive } = row;
      const gate = measure(() => screen(root), cold.screen ??= []);
      assert.equal(gate.selected, Boolean(archive));
      if (!archive) continue;
      assert.deepEqual(gate, archive.gate);
      row.forced = { ...root, b: root.options.find(o => o.id === gate.id) };
      assert.equal(root.a.id, archive.baseline);
      assert(row.forced.b);
      const ref = measure(() => compare(row.forced, archive.first, design.selectN), cold.reference ??= []);
      assert.deepEqual(ref, archive.selection);
      const total = measure(() => compareTotals(row.forced, archive.first, design.selectN), cold.totals ??= []);
      assert.deepEqual(total, { total: ref.total, n: ref.n });
      assert.equal(accept(total), archive.chosen);
    }
  }
  for (let rep = 0; rep < repeats; rep++) {
    for (const row of Object.values(cases).flat()) {
      const { root, archive, forced, screenMs, referenceMs, totalsMs } = row;
      const gate = measure(() => screen(root), screenMs);
      assert.equal(gate.selected, Boolean(archive));
      if (!archive) continue;
      assert.deepEqual(gate, archive.gate);
      for (const i of rep % 2 ? [1, 0] : [0, 1]) {
        const measured = measure(() => warm[i](forced, archive.first, design.selectN),
          i ? totalsMs : referenceMs);
        assert.deepEqual(measured.total, archive.selection.total);
        assert.equal(accept(measured), archive.chosen);
      }
    }
  }
  const all = Object.values(cases).flat();
  const checkAll = rows.map(row => {
    const [root] = collect('middle', row.seed - design.seed, 1, design.seed);
    assert.equal(root.a.id, row.baseline);
    const forced = { ...root, b: root.options.find(o => o.id === row.gate.id) };
    const total = compareTotals(forced, row.first, design.selectN);
    assert.deepEqual(total, { total: row.selection.total, n: row.selection.n });
    assert.equal(accept(total), row.chosen);
    return row.chosen;
  });
  const metric = key => stats(all.flatMap(row => row[key]));
  return {
    environment: { node: process.version, os: process.platform, arch: process.arch, cpu: cpus()[0]?.model },
    design: { repeats, paths: design.selectN, fixtureSeeds: Object.fromEntries(
      Object.entries(cases).map(([group, fixtures]) => [group, fixtures.map(f => f.root.seed)])) },
    equivalence: { nominations: checkAll.length, accepted: checkAll.filter(Boolean).length,
      pairedPaths: checkAll.length * design.selectN },
    firstObservedMs: Object.fromEntries(Object.entries(cold).map(([k, v]) => [k, v[0]])),
    warmMs: { screen: metric('screenMs'), reference: metric('referenceMs'), totals: metric('totalsMs'),
      referenceCombined: stats(all.flatMap(row => row.referenceMs.map((ms, i) => ms + row.screenMs[i]))),
      totalsCombined: stats(all.flatMap(row => row.totalsMs.map((ms, i) => ms + row.screenMs[i]))) },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify(profile(), null, 2));
