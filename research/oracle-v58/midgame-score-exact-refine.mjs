import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { study } from './midgame-score-exact-continuation.mjs';
import { summarize } from './paired-benchmark.mjs';

const load = path => JSON.parse(readFileSync(path));
const prior = load(new URL('./midgame-score-exact-continuation-results.json', import.meta.url));
// Two positive and two negative diagnostic cases, including the formerly
// adverse position. This is diagnostic work, not a population holdout.
const design = { focus: [840091, 840146, 840197, 840313], first: 49000000, parts: 2, perPart: 32 };
const denom = BigInt(prior.summary.denominator);
const gain = x => Number(BigInt(x)) / Number(denom);
const labels = new Map(prior.summary.labels.map((r, i) => [r.seed, [i, r.exactTail.mean]]));
function check(rows) {
  assert.deepEqual(rows.map(r => [r.seed, r.part]), design.focus.flatMap(s => [[s, 0], [s, 1]]));
  return design.focus.map(seed => {
    const [i, old] = labels.get(seed);
    const group = rows.filter(r => r.seed === seed);
    for (const r of group) {
      assert.equal(r.start, design.first + i * prior.design.stride + r.part * design.perPart);
      assert.equal(r.pairs.length, design.perPart);
      for (const pair of r.pairs) {
        assert.equal(pair.gain !== null, pair.statuses.every(x => x === 'SOLVED_INTEGER'));
        assert.equal(pair.statuses.length, 2);
        assert(pair.statuses.every(x => ['SOLVED_INTEGER', 'STATE_LIMIT', 'TIMEOUT'].includes(x)));
      }
    }
    const pairs = group.flatMap(r => r.pairs);
    const solved = pairs.filter(p => p.gain !== null);
    const exactTail = pairs.length === solved.length ? summarize(solved.map(p => gain(p.gain))) : null;
    return { seed, prior16ExactTailMean: old, n: pairs.length, solved: solved.length, exactTail,
      v1: summarize(pairs.map(p => p.v1)) };
  });
}
const [mode, ...rest] = process.argv.slice(2);
if (mode === '--merge') {
  const rows = rest.flatMap(load);
  console.log(JSON.stringify({ design, rows, summary: check(rows) }, null, 2));
} else if (mode === '--frozen') {
  const data = load(new URL('./midgame-score-exact-refine-results.json', import.meta.url));
  assert.deepEqual(data.design, design); assert.deepEqual(data.summary, check(data.rows));
  console.log('PASS: fixed exact-tail replay strata, disjoint paths and complete pairing accounting');
} else {
  const [seed, part] = rest.map(Number);
  assert(design.focus.includes(seed) && [0, 1].includes(part));
  const [i] = labels.get(seed);
  const [row] = study(mode, [i], { first: design.first, offset: part * design.perPart, n: design.perPart });
  console.log(JSON.stringify([{ ...row, part }]));
}
