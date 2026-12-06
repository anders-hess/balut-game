import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cachedV1Guide, fastV1Guide } from './fast-v1-guide.mjs';
import { compareTotals } from './midgame-confirm-runtime.mjs';
import { accept } from './midgame-score-confirm.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { fairRollStream, summarize } from './paired-benchmark.mjs';
import { actionId, suffixScore } from './rollout-screen.mjs';
import { classifyOptions } from './threshold-score-audit.mjs';
import { collect, screen } from './whole-board-score-gate.mjs';

const load = name => JSON.parse(readFileSync(name));
const large = process.env.ORACLE_EARLY_LARGE === '1';
const archives = (large ? ['large'] : ['results', 'replication']).map(name =>
  load(new URL('./early-confirm-exact-games-' + name + '.json', import.meta.url)));
const selected = archives.flatMap(r => r.rows.filter(x => x.chosen).map(x => ({ ...x, base: r.design.seed })));
const design = { v1: large ? 113000000 : 91000000, prefix: large ? 117000000 : 94000000,
  middle: large ? 121000000 : 97000000, stride: 2048,
  n: large ? 24 : 16, selectN: 256, tail: 7, cap: 100000, timeoutMs: 12000 };
const D = 7776n ** BigInt(design.tail * 3);
const DIV = Number(D);
const dice = [1, 2, 3, 4, 5];
assert(design.v1 + selected.length * design.stride < design.prefix);
assert(design.prefix + selected.length * design.stride < design.middle);
assert(archives.at(-1).design.middlePaths + archives.at(-1).design.games * design.stride < design.v1);

function arm(binary, root, forced, stream, midFirst, cache) {
  let checked = false, picked = false, tail;
  const guide = p => {
    const choice = fastV1Guide(p);
    if (checked || p.turnsRemaining < 12 || p.turnsRemaining > 16 || p.rollsRemaining !== 0 ||
        choice.type !== 'SCORE_NOW') return choice;
    const options = classifyOptions(p), a = options.find(o => o.id === actionId(choice));
    if (!a || options.length < 2) return choice;
    checked = true;
    const gate = screen({ position: p, a, options });
    if (!gate.selected) return choice;
    const b = options.find(o => o.id === gate.id);
    assert(b);
    const selection = compareTotals({ position: p, a, b }, midFirst, design.selectN, cachedV1Guide().guide);
    if (!accept(selection)) return choice;
    picked = true;
    return b.action;
  };
  suffixScore(root.position, forced, stream, guide, p => {
    if (p.turnsRemaining === design.tail && p.rollsRemaining === 2) tail = p.scorecard;
  });
  assert(tail);
  const key = JSON.stringify(tail);
  if (!cache.has(key)) {
    const x = nativeProbe(binary, { scorecard: tail, turnsRemaining: design.tail,
      rollsRemaining: 2, currentDice: dice }, design.cap, design.timeoutMs, { beforeRoll: true });
    if (x.turnStart) assert.equal(x.turnStart.denominator, D);
    cache.set(key, { status: x.status, value: x.turnStart?.numerator });
  }
  return { ...cache.get(key), picked };
}

function checkRoots(binary, indices) {
  return indices.map(i => {
    const p = selected[i], [root] = collect('early', p.seed - p.base, 1, p.base);
    assert.equal(root.a.id, p.baseline);
    assert.deepEqual(screen(root), p.gate);
    const b = root.options.find(o => o.id === p.gate.id);
    assert(b);
    const confirmation = compareTotals({ ...root, b }, design.v1 + i * design.stride,
      design.selectN, cachedV1Guide().guide).total;
    const cache = new Map(), start = design.prefix + i * design.stride;
    const pairs = Array.from({ length: design.n }, (_, j) => {
      const stream = fairRollStream(start + j);
      const midFirst = design.middle + (i * design.n + j) * design.stride;
      const x = arm(binary, root, root.a.action, stream, midFirst, cache);
      const y = arm(binary, root, b.action, stream, midFirst, cache);
      return { statuses: [x.status, y.status], middle: [x.picked, y.picked],
        gain: x.value === undefined || y.value === undefined ? null : String(y.value - x.value) };
    });
    return { seed: p.seed, start, confirmation, pairs };
  });
}
function check(rows) {
  assert.deepEqual(rows.map(r => r.seed), selected.map(p => p.seed));
  const labels = rows.map((r, i) => {
    assert.equal(r.start, design.prefix + i * design.stride);
    assert.equal(r.pairs.length, design.n);
    for (const p of r.pairs) {
      assert.equal(p.statuses.length, 2);
      assert(p.statuses.every(x => ['SOLVED_INTEGER', 'STATE_LIMIT', 'TIMEOUT'].includes(x)));
      assert.equal(p.gain !== null, p.statuses.every(x => x === 'SOLVED_INTEGER'));
      assert.equal(p.middle.length, 2); assert(p.middle.every(x => typeof x === 'boolean'));
    }
    const solved = r.pairs.filter(p => p.gain !== null);
    return { seed: r.seed, prior: selected[i].selection.total.mean, freshV1: r.confirmation,
      solved: solved.length, hybrid: solved.length === r.pairs.length ?
        summarize(solved.map(p => Number(BigInt(p.gain)) / DIV)) : null };
  });
  const complete = labels.filter(r => r.hybrid !== null);
  const group = xs => ({ positive: xs.filter(x => x > 0).length,
    zero: xs.filter(x => x === 0).length, negative: xs.filter(x => x < 0).length,
    stats: summarize(xs) });
  const middleChanges = rows.flatMap(r => r.pairs).reduce(([a, b], p) =>
    [a + Number(p.middle[0]), b + Number(p.middle[1])], [0, 0]);
  const allComplete = complete.length === labels.length;
  const bySeed = new Map(complete.map(r => [r.seed, r.hybrid.mean]));
  assert.equal(bySeed.size, complete.length);
  const population = archives.flatMap(({ design: d }) => Array.from({ length: d.games },
    (_, i) => bySeed.get(d.seed + i) ?? 0));
  return { roots: labels.length, complete: complete.length,
    solvedPairs: labels.reduce((s, r) => s + r.solved, 0), pairs: labels.length * design.n,
    denominator: String(D), middleChanges, selectedV1: group(labels.map(r => r.prior)),
    freshV1: group(labels.map(r => r.freshV1.mean)),
    hybrid: allComplete ? group(complete.map(r => r.hybrid.mean)) : null,
    ...(large ? { cohort: { games: population.length,
      hybrid: allComplete ? group(population) : null } } : {}), labels };
}

const filename = large ? 'early-confirm-exact-transfer-large.json' : 'early-confirm-exact-transfer-results.json';
const [mode, ...rest] = process.argv.slice(2);
if (mode === '--merge') {
  const rows = rest.flatMap(load);
  const summary = check(rows);
  if (large) {
    // One trace per line keeps the full replay artifact compact.
    console.log('{"design":' + JSON.stringify(design) + ',"rows":[\n' +
      rows.map(row => JSON.stringify(row)).join(',\n') +
      '\n],"summary":' + JSON.stringify(summary, null, 2) + '}');
  } else console.log(JSON.stringify({ design, rows, summary }, null, 2));
} else if (mode === '--frozen') {
  const report = load(new URL(filename, import.meta.url));
  assert.deepEqual(report.design, design); assert.deepEqual(report.summary, check(report.rows));
  console.log('PASS: independent dice, complete frozen roots and exact-tail pairing');
} else {
  console.log(JSON.stringify(checkRoots(mode, rest.map(Number))));
}
