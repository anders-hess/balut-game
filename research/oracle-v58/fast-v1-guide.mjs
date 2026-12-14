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

// Research-only V1 policy cache. A board's score and hold values do not
// depend on actual dice order, but tie-breaking at the root still does.
export function cachedV1Guide(maxBoards = 256) {
  assert(Number.isInteger(maxBoards) && maxBoards > 0);
  const boards = new Map();
  const metrics = { boardHits: 0, boardMisses: 0, basePlans: 0, secondPlans: 0, maxBoards: 0 };
  function guide({ currentDice, rollsRemaining, scorecard, turnsRemaining }, { rerollOnly = false } = {}) {
    assert(!rerollOnly || rollsRemaining > 0);
    assert([0, 1, 2].includes(rollsRemaining));
    const key = turnsRemaining + ':' + CATEGORIES.map(c => scorecard[c].join(',')).join('|');
    let board = boards.get(key);
    if (!board) {
      metrics.boardMisses++;
      if (boards.size === maxBoards) boards.delete(boards.keys().next().value);
      const open = CATEGORIES.map((cat, c) => scorecard[cat].includes(null) ? c : -1).filter(c => c >= 0);
      assert(open.length > 0);
      board = { open, values: CATEGORIES.map(() => []) };
      boards.set(key, board);
      metrics.maxBoards = Math.max(metrics.maxBoards, boards.size);
    } else {
      metrics.boardHits++;
      boards.delete(key);
      boards.set(key, board);
    }
    const root = ROLL_ID.get(rollKey(currentDice));
    assert(root !== undefined);
    const { open, values } = board;
    if (!rollsRemaining && open.length === 1) {
      const c = open[0];
      return { type: 'SCORE_NOW', category: CATEGORIES[c], smallPoints: ROLL_SCORE[root][c], bpiv: 0 };
    }
    function scoreQ(c, i) {
      const score = ROLL_SCORE[i][c];
      return values[c][score] ??= bpivScoreNow(CATEGORIES[c], ROLLS[i], scorecard, turnsRemaining).bpiv;
    }
    let best = null;
    for (const c of open) {
      const bpiv = scoreQ(c, root);
      if (!best || bpiv > best.bpiv) {
        best = { type: 'SCORE_NOW', category: CATEGORIES[c], smallPoints: ROLL_SCORE[root][c], bpiv };
      }
    }
    if (!rollsRemaining) return best;
    if (!board.once) {
      const stops = ROLLS.map((_, i) => {
        let top = -Infinity;
        for (const c of open) {
          const q = scoreQ(c, i);
          if (q > top) top = q;
        }
        return top;
      });
      board.stops = stops;
      board.once = holdQ(stops);
      metrics.basePlans++;
    }
    if (rollsRemaining === 2 && !board.twice) {
      const afterOne = board.stops.map((stop, i) => {
        let top = stop;
        for (const h of HOLDS_BY_ROLL[i]) if (board.once[h] > top) top = board.once[h];
        return top;
      });
      board.twice = holdQ(afterOne);
      metrics.secondPlans++;
    }
    const heldValues = rollsRemaining === 2 ? board.twice : board.once;
    if (rerollOnly) best = null;
    for (const held of legalHolds(currentDice)) {
      const bpiv = heldValues[HOLD_ID.get(held.join(''))];
      if (!best || bpiv > best.bpiv) best = { type: 'REROLL', held, bpiv };
    }
    return best;
  }
  return { guide, metrics };
}

// Offline lookup for all next-turn opening rolls. This is v1's within-turn
// heuristic value, not expected final Big Points.
export function firstRollValueTable(scorecard, turnsRemaining) {
  const values = CATEGORIES.map(() => []);
  const open = CATEGORIES.map((cat,c)=>scorecard[cat].includes(null)?c:-1).filter(c=>c>=0);
  assert(open.length);
  const stops=ROLLS.map((dice,i)=>Math.max(...open.map(c=>{
    const score=ROLL_SCORE[i][c];
    return values[c][score] ??= bpivScoreNow(CATEGORIES[c],dice,scorecard,turnsRemaining).bpiv;
  })));
  const advance=stopsOrOne=>{
    const holds=holdQ(stopsOrOne);
    return stops.map((s,i)=>Math.max(s,...HOLDS_BY_ROLL[i].map(h=>holds[h])));
  };
  const lookup=advance(advance(stops));
  const mean=DIST[5].reduce((s,r,i)=>s+r.prob*lookup[i],0);
  assert(Math.abs(DIST[5].reduce((s,r,i)=>s+r.prob*(lookup[i]-mean),0))<1e-12);
  return {mean,value:dice=>lookup[ROLL_ID.get(rollKey(dice))]};
}

export function firstRollControl(scorecard, turnsRemaining) {
  const {mean,value}=firstRollValueTable(scorecard,turnsRemaining);
  return dice=>value(dice)-mean;
}
