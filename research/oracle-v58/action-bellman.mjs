import { BIG_POINT_RULES, CATEGORIES, NUM_COLUMNS } from '../../src/logic/gameConstants.js';
import { calculateScore, calcTotals, getTargetColumn } from '../../src/logic/scoring.js';
import { DIST } from '../../src/logic/oracle/probabilities.js';

const D = 7776n;
const histogram = (dice) => {
  const counts = Array(6).fill(0);
  for (const die of dice) counts[die - 1]++;
  return counts;
};
const keyOf = (dice) => histogram(dice).join('');
const ROLLS = DIST[5].map(({ values }) => values);
const ROLL_INDEX = new Map(ROLLS.map((dice, index) => [keyOf(dice), index]));
// Determine all legal physical scores and extrema from the actual rule engine.
const SCORES = ROLLS.map((dice) => CATEGORIES.map((cat) => calculateScore(cat, dice) ?? 0));
// Imported scorecards may include a historical Choice scratch (0); future
// actions still use exactly the scores offered by the live game reducer.
const MAX_HORIZON = 4;
const SPAN = CATEGORIES.map((_, c) => {
  const scores = new Set(SCORES.map((row) => row[c]));
  return { scores, min: Math.min(...scores), max: Math.max(...scores) };
});
const FACT = [1, 1, 2, 6, 24, 120];
const weight = (dice) => BigInt(FACT[dice.length] /
  histogram(dice).reduce((den, n) => den * FACT[n], 1)) * 6n ** BigInt(5 - dice.length);

const HOLDS = DIST.slice(0, 5).flatMap((dist) => dist.map(({ values: held }) => ({
  held, id: 'hold:' + keyOf(held), counts: histogram(held),
  outcomes: DIST[5 - held.length].map(({ values }) => [
    ROLL_INDEX.get(keyOf([...held, ...values])), weight(values),
  ]),
})));
const VALID_HOLDS = ROLLS.map((dice) => {
  const counts = histogram(dice);
  return HOLDS.map((hold, index) => hold.counts.every((n, i) => n <= counts[i]) ? index : -1)
    .filter((i) => i >= 0);
});
const FIRST = ROLLS.map(weight);
const max = (a, b) => a > b ? a : b;

const total = (card) => BigInt(calcTotals(card).totalBig);
const fill = (card, side) => Object.fromEntries(CATEGORIES.map((cat, c) =>
  [cat, card[cat].map((n) => n ?? SPAN[c][side])]));
const stops = (card, index) => CATEGORIES.flatMap((cat, c) => {
  const score = SCORES[index][c];
  const column = getTargetColumn(card, cat, score);
  if (column < 0) return [];
  const row = card[cat].slice();
  row[column] = score;
  return [{ id: 'score:' + cat + ':' + score, type: 'SCORE_NOW', category: cat,
    column, score, next: { ...card, [cat]: row } }];
});

function chance(hold, values) {
  return hold.outcomes.reduce((sum, [i, w]) => sum + w * values[i], 0n);
}
function advance(stop, rolls) {
  const held = HOLDS.map((hold) => chance(hold, rolls));
  return stop.map((value, i) => VALID_HOLDS[i]
    .reduce((best, j) => max(best, held[j]), value));
}
// Two boards are equivalent for future Big Points if they have the same
// open slots per category, sum-category progress, filled-category positive
// counts, Balut count and total Small Points. Column selection cannot change
// any of these updates; at the observed root we still report the live column.
function boardKey(card) {
  let totalSmall = 0;
  let key = '';
  for (const cat of CATEGORIES) {
    let open = 0;
    let sum = 0;
    let positive = 0;
    for (const n of card[cat]) {
      if (n === null) open++;
      else if (n > 0) { sum += n; positive++; }
    }
    totalSmall += sum;
    key += open + ':' + (BIG_POINT_RULES[cat].type === 'sum' ? sum : positive) + ',';
  }
  return key + totalSmall;
}

function solveSide(card, diceIndex, rerolls, horizon, side, memo) {
  function stopValues(board, turnsAfter) {
    const values = Array(ROLLS.length).fill(null);
    for (const [c, cat] of CATEGORIES.entries()) {
      if (!board[cat].includes(null)) continue;
      const byScore = new Map();
      for (const score of SPAN[c].scores) {
        const col = getTargetColumn(board, cat, score);
        const row = board[cat].slice();
        row[col] = score;
        byScore.set(score, leaf({ ...board, [cat]: row }, turnsAfter));
      }
      for (let i = 0; i < ROLLS.length; i++) {
        const q = byScore.get(SCORES[i][c]);
        values[i] = values[i] === null ? q : max(values[i], q);
      }
    }
    return values;
  }

  function leaf(board, turns) {
    if (turns === 0) return total(fill(board, side));
    const key = turns + ':' + boardKey(board);
    if (memo.has(key)) return memo.get(key);
    const stop = stopValues(board, turns - 1);
    const once = advance(stop.map((n) => n * D), stop);
    const twice = advance(stop.map((n) => n * D ** 2n), once);
    const result = twice.reduce((sum, value, i) => sum + value * FIRST[i], 0n);
    memo.set(key, result);
    return result;
  }

  const scale = D ** BigInt(rerolls);
  const out = stops(card, diceIndex).map(({ next, ...action }) =>
    ({ ...action, value: leaf(next, horizon - 1) * scale }));
  if (rerolls) {
    const stop = stopValues(card, horizon - 1);
    const continuation = rerolls === 2 ? advance(stop.map((n) => n * D), stop) : stop;
    for (const i of VALID_HOLDS[diceIndex]) {
      const hold = HOLDS[i];
      out.push({ id: hold.id, type: 'REROLL', held: hold.held.slice(), value: chance(hold, continuation) });
    }
  }
  return out;
}

/**
 * Research-only. Enumerate all category outcomes (including legal zeroes) and
 * unique reroll multisets. Evaluate the present turn and optionally up to three further
 * turns. Intervals use exact integer arithmetic with one common denominator.
 * There is no connection to the deployed app or the existing exact router.
 */
export function evaluate({ scorecard, currentDice, rollsRemaining, lookahead }) {
  if (!Array.isArray(currentDice) || currentDice.length !== 5 ||
    !currentDice.every((die) => Number.isInteger(die) && die >= 1 && die <= 6) ||
    ![0, 1, 2].includes(rollsRemaining)) throw new TypeError('Expected five fair dice and 0–2 rerolls');
  let remaining = 0;
  for (const [i, cat] of CATEGORIES.entries()) {
    const row = scorecard?.[cat];
    if (!Array.isArray(row) || row.length !== NUM_COLUMNS ||
      !Array.from(row).every((n) => n === null || n === 0 || SPAN[i].scores.has(n))) {
      throw new TypeError('Invalid scorecard row: ' + cat);
    }
    remaining += row.filter((n) => n === null).length;
  }
  if (remaining === 0) return { status: 'TERMINAL', totalBigPoints: Number(total(scorecard)), actions: [] };
  const horizon = Math.min(lookahead ?? (remaining <= 2 ? 2 : 1), remaining);
  if (!Number.isInteger(horizon) || horizon < 1 || horizon > MAX_HORIZON) {
    throw new RangeError('Supported lookahead is 1–4 turns');
  }
  const diceIndex = ROLL_INDEX.get(keyOf(currentDice));
  const lows = solveSide(scorecard, diceIndex, rollsRemaining, horizon, 'min', new Map());
  const highs = remaining === horizon ? lows :
    solveSide(scorecard, diceIndex, rollsRemaining, horizon, 'max', new Map());
  const denominator = D ** BigInt(3 * (horizon - 1) + rollsRemaining);
  const actions = lows.map(({ value, ...action }, i) => {
    const upper = highs[i].value;
    if (value > upper || highs[i].id !== action.id) throw new Error('Inconsistent action bounds');
    return { ...action, lower: value, upper };
  });
  actions.sort((a, b) => a.lower === b.lower ? a.id.localeCompare(b.id) : a.lower > b.lower ? -1 : 1);
  const best = actions[0];
  const optimalActionIds = actions
    .filter((action) => actions.every((rival) => rival.id === action.id || action.lower >= rival.upper))
    .map(({ id }) => id);
  const strictlyPruned = actions.filter(({ upper }) => upper < best.lower).map(({ id }) => id);
  return {
    status: remaining === horizon ? 'EXACT' : optimalActionIds.length ? 'CERTIFIED' : 'BOUNDED',
    denominator, horizon, remaining, actions, optimalActionIds, strictlyPruned,
  };
}
