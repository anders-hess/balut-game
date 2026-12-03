import assert from 'node:assert/strict';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { bpivScoreNow } from '../../src/logic/oracle/bpiv.js';
import { DIST, uniqueSubsets } from '../../src/logic/oracle/probabilities.js';
import { scoreCell } from '../../src/logic/oracle/scoring.js';

// Offline research guide only. Preserve the deployed choice (including tie
// order and floating-point reduction order) without creating UI details.
const rollKey = (dice) => dice.slice().sort((a, b) => a - b).join('');
const ROLLS = DIST[5].map(({ values }) => values);
const ROLL_ID = new Map(ROLLS.map((dice, i) => [dice.join(''), i]));
const ROLL_SCORE = ROLLS.map((dice) => CATEGORIES.map((cat) => scoreCell(cat, dice)));
const HOLD_ID = new Map();
const TRANSITIONS = [];
for (const { values: held } of DIST.slice(0, 5).flat()) {
  HOLD_ID.set(held.join(''), TRANSITIONS.length);
  const outcomes = DIST[5 - held.length];
  TRANSITIONS.push({
    indices: Uint16Array.from(outcomes, ({ values }) => {
      const i = ROLL_ID.get(rollKey([...held, ...values]));
      assert(i !== undefined);
      return i;
    }),
    weights: Float64Array.from(outcomes, ({ prob }) => prob),
  });
}
const legalHolds = (dice) => uniqueSubsets(dice).filter((h) => h.length < 5);
const HOLDS_BY_ROLL = ROLLS.map((dice) => legalHolds(dice).map((held) => HOLD_ID.get(held.join(''))));

function holdQ(values) {
  return TRANSITIONS.map(({ indices, weights }) => {
    let v = 0;
    for (let i = 0; i < indices.length; i++) v += weights[i] * values[indices[i]];
    return v;
  });
}

export function fastV1Guide({ currentDice, rollsRemaining, scorecard, turnsRemaining }) {
  assert([0, 1, 2].includes(rollsRemaining));
  const open = CATEGORIES.map((cat, c) => scorecard[cat].includes(null) ? c : -1).filter((c) => c >= 0);
  assert(open.length > 0);
  const root = ROLL_ID.get(rollKey(currentDice));
  assert(root !== undefined);
  const values = CATEGORIES.map(() => []);
  // The actual BPIV scorer uses dice only to obtain scoreCell(cat, dice).
  // Reuse it for each distinct (category, score) on this same scorecard.
  function scoreQ(c, i) {
    const score = ROLL_SCORE[i][c];
    return values[c][score] ??= bpivScoreNow(CATEGORIES[c], ROLLS[i], scorecard, turnsRemaining).bpiv;
  }
  let best = null;
  // This is the deployed forced-action shortcut, including its display BPIV.
  if (!rollsRemaining && open.length === 1) {
    const c = open[0];
    return { type: 'SCORE_NOW', category: CATEGORIES[c], smallPoints: ROLL_SCORE[root][c], bpiv: 0 };
  }
  // Score options are inserted before reroll options in the deployed sort.
  for (const c of open) {
    const bpiv = scoreQ(c, root);
    if (!best || bpiv > best.bpiv) {
      best = { type: 'SCORE_NOW', category: CATEGORIES[c], smallPoints: ROLL_SCORE[root][c], bpiv };
    }
  }
  if (!rollsRemaining) return best;
  const stops = ROLLS.map((_, i) => {
    let top = -Infinity;
    for (const c of open) {
      const q = scoreQ(c, i);
      if (q > top) top = q;
    }
    return top;
  });
  let heldValues = holdQ(stops);
  if (rollsRemaining === 2) {
    const afterOne = stops.map((stop, i) => {
      let top = stop;
      for (const h of HOLDS_BY_ROLL[i]) if (heldValues[h] > top) top = heldValues[h];
      return top;
    });
    heldValues = holdQ(afterOne);
  }
  // The root's physical dice ordering matters on ties in uniqueSubsets().
  for (const held of legalHolds(currentDice)) {
    const bpiv = heldValues[HOLD_ID.get(held.join(''))];
    if (bpiv > best.bpiv) best = { type: 'REROLL', held, bpiv };
  }
  return best;
}
