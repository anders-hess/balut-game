import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { contrast } from './scratch-score-contrast.mjs';

const z = 'score:fives:0', z2 = 'score:straight:0', p = 'score:choice:13', p2 = 'score:sixes:18';
const nominees = { scratch: z, positive: p };
const values = { [z]: 7n, [z2]: 8n, [p]: 6n, [p2]: 9n };
assert.deepEqual(contrast(values, z, nominees), {
  bestFamily: 'positive', baseFamily: 'scratch', challenger: p,
  scratchTop: [z2], positiveTop: [p2], familyMargin: 1n, v1Regret: 2n,
  challengerDelta: -1n, challengerRegret: 3n,
});
const reverse = contrast({ ...values, [z2]: 12n }, p2, nominees);
assert.equal(reverse.bestFamily, 'scratch');
assert.equal(reverse.familyMargin, -3n);
assert.equal(reverse.challengerDelta, -2n);
const tie = contrast({ ...values, [z2]: 9n }, p2, nominees);
assert.equal(tie.bestFamily, 'tie');
assert.equal(tie.v1Regret, 0n);
assert.throws(() => contrast({ ...values, 'hold:1': 40n }, p2, nominees));
assert.throws(() => contrast(values, z, { scratch: p, positive: p }));

if (process.argv.includes('--frozen')) {
  const { rows } = JSON.parse(readFileSync(new URL('./scratch-score-contrast-results.json', import.meta.url)));
  const fresh = rows.filter(r => r.source === 'fresh');
  assert.equal(fresh.length, 24);
  assert.equal(rows.filter(r => r.source === 'archive').length, 12);
  for (const turns of [8, 9, 10]) for (const zeros of [true, false]) {
    assert.equal(fresh.filter(r => r.position.turnsRemaining === turns && r.baseline.endsWith(':0') === zeros).length, 4);
  }
  assert.equal(new Set(rows.map(r => [r.seed, r.position.turnsRemaining].join(':'))).size, rows.length);
  assert.equal(rows.filter(r => r.source === 'archive' && r.priorSolved && r.exact?.bestFamily === 'positive').length, 4);
  for (const r of rows) {
    assert.equal(r.position.rollsRemaining, 0);
    if (!r.exact) continue;
    const ex = r.exact;
    const residual = ex.v1RegretBP - ex.challengerDeltaBP - ex.challengerRegretBP;
    assert(Math.abs(residual) < 1e-12 && ex.v1RegretBP >= 0 && ex.challengerRegretBP >= 0);
    assert.equal(ex.bestFamily, ex.familyMarginBP > 0 ? 'positive' : ex.familyMarginBP < 0 ? 'scratch' : 'tie');
  }
}
console.log('PASS: bidirectional family contrast, candidate loss despite exact switch, ties, and frozen counts');
