import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { collect } from './whole-board-score-gate.mjs';
import { studySelected } from './midgame-score-exact-continuation.mjs';
import { summarize } from './paired-benchmark.mjs';

const load = path => JSON.parse(readFileSync(path));
const prior = load(new URL('./midgame-score-confirm-results.json', import.meta.url));
const selected = prior.rows.filter(r => r.chosen);
const design = { first: 54000000, stride: 2048, n: 24, games: prior.design.games };
const D = 7776n ** 21n;
function check(rows) {
  assert.deepEqual(rows.map(r => r.seed), selected.map(r => r.seed));
  const labels = rows.map((r, i) => {
    assert.equal(r.start, design.first + i * design.stride);
    assert.equal(r.pairs.length, design.n);
    for (const p of r.pairs) {
      assert(Number.isInteger(p.v1));
      assert.equal(p.statuses.length, 2);
      assert(p.statuses.every(x => ['SOLVED_INTEGER', 'STATE_LIMIT', 'TIMEOUT'].includes(x)));
      assert.equal(p.gain !== null, p.statuses.every(x => x === 'SOLVED_INTEGER'));
    }
    const solved = r.pairs.filter(p => p.gain !== null);
    return { seed: r.seed, solved: solved.length, priorV1: selected[i].evaluation.total.mean,
      sampledV1: summarize(r.pairs.map(p => p.v1)),
      exactTail: solved.length === r.pairs.length
        ? summarize(solved.map(p => Number(BigInt(p.gain)) / Number(D))) : null };
  });
  const complete = labels.filter(r => r.exactTail !== null);
  const full = complete.length === labels.length;
  const bySeed = new Map(complete.map(r => [r.seed, r.exactTail.mean]));
  return { games: design.games, roots: labels.length, complete: complete.length,
    solvedPairs: labels.reduce((s, r) => s + r.solved, 0), pairs: labels.length * design.n,
    positive: complete.filter(r => r.exactTail.mean > 0).length,
    negative: complete.filter(r => r.exactTail.mean < 0).length,
    conditional: full ? summarize(complete.map(r => r.exactTail.mean)) : null,
    allPrefixes: full ? summarize(Array.from({ length: design.games }, (_, i) =>
      bySeed.get(prior.design.seed + i) ?? 0)) : null, labels };
}
const [mode, ...rest] = process.argv.slice(2);
if (mode === '--merge') {
  const rows = rest.flatMap(load);
  console.log(JSON.stringify({ design, rows, summary: check(rows) }, null, 2));
} else if (mode === '--frozen') {
  const r = load(new URL('./midgame-confirm-exact-transfer-results.json', import.meta.url));
  assert.deepEqual(r.design, design); assert.deepEqual(r.summary, check(r.rows));
  console.log('PASS: all frozen accepted actions, disjoint dice and exact-tail pairing accounting');
} else {
  const indices = rest.map(Number);
  const low = selected[indices[0]].seed - prior.design.seed;
  const high = selected[indices.at(-1)].seed - prior.design.seed;
  const roots = collect('middle', low, high - low + 1, prior.design.seed);
  for (const i of indices) assert.equal(roots.find(r => r.seed === selected[i].seed).a.id, selected[i].baseline);
  console.log(JSON.stringify(studySelected(mode, selected, roots, indices, design)));
}
