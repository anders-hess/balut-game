import { BIG_POINT_RULES, CATEGORIES, NUM_COLUMNS } from '../../src/logic/gameConstants.js';
import { calcBonus, calculateScore, calcTotals, getTargetColumn } from '../../src/logic/scoring.js';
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

function validatePosition(scorecard, currentDice, rollsRemaining) {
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
  return remaining;
}

/**
 * Research-only. Enumerate all category outcomes (including legal zeroes) and
 * unique reroll multisets. Evaluate the present turn and optionally up to three further
 * turns. Intervals use exact integer arithmetic with one common denominator.
 * There is no connection to the deployed app or the existing exact router.
 */
export function evaluate({ scorecard, currentDice, rollsRemaining, lookahead }) {
  const remaining = validatePosition(scorecard, currentDice, rollsRemaining);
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

// These are frequencies with a common denominator, never rounded probabilities.
export const FOCUS_TURN_DENOMINATOR = D ** 3n;
// Exact probability for a different objective than maximizing raw score:
// finish this dedicated turn with category score at least the threshold.
export function optimalThresholdMass(category, need) {
  const cat = CATEGORIES.indexOf(category);
  if (cat < 0 || !Number.isSafeInteger(need)) throw new RangeError('Illegal target');
  let previous = SCORES.map(row => BigInt(row[cat] >= need));
  for (const scale of [D, D ** 2n]) {
    const held = HOLDS.map(hold => chance(hold, previous));
    previous = SCORES.map((row, i) => {
      let best = row[cat] >= need ? scale : 0n;
      for (const h of VALID_HOLDS[i]) if (held[h] > best) best = held[h];
      return best;
    });
  }
  return previous.reduce((total, mass, i) => total + mass * FIRST[i], 0n);
}
function addMass(out, dist, weight) {
  for (let k = 0; k < dist.length; k++) if (dist[k]) out[k] += dist[k] * weight;
}

function categoryFocus(c) {
  const size = SPAN[c].max + 1;
  let previous = SCORES.map((row) => {
    const mass = Array(size).fill(0n);
    mass[row[c]] = 1n;
    return { mass, expectedScore: BigInt(row[c]) };
  });
  for (const scale of [D, D ** 2n]) {
    const expected = previous.map((entry) => entry.expectedScore);
    const held = HOLDS.map((hold) => chance(hold, expected));
    const prior = previous;
    previous = SCORES.map((row, i) => {
      let expectedScore = BigInt(row[c]) * scale;
      let best = -1;
      for (const h of VALID_HOLDS[i]) {
        if (held[h] > expectedScore) { expectedScore = held[h]; best = h; }
      }
      const mass = Array(size).fill(0n);
      if (best === -1) mass[row[c]] = scale;
      else for (const [j, w] of HOLDS[best].outcomes) addMass(mass, prior[j].mass, w);
      return { mass, expectedScore };
    });
  }
  const distribution = Array(size).fill(0n);
  previous.forEach(({ mass }, i) => addMass(distribution, mass, FIRST[i]));
  return distribution;
}

let focusCache;
function focused() { return focusCache ??= CATEGORIES.map((_, c) => categoryFocus(c)); }

export function dedicatedScoreMass(category) {
  const c = CATEGORIES.indexOf(category);
  if (c === -1) throw new RangeError('Illegal category');
  return focused()[c].slice();
}

function convolve(a, b) {
  const out = Array(a.length + b.length - 1).fill(0n);
  for (let i = 0; i < a.length; i++) if (a[i]) {
    for (let j = 0; j < b.length; j++) if (b[j]) out[i + j] += a[i] * b[j];
  }
  return out;
}

let rowDistributions;
function newScheduleEvaluator() {
  const focus = focused();
  rowDistributions ??= focus.map((dist) => {
    const powers = [[1n]];
    for (let n = 0; n < NUM_COLUMNS; n++) powers.push(convolve(powers.at(-1), dist));
    return powers;
  });
  const bonusCache = new Map();
  return (card, remaining, open) => {
    const den = FOCUS_TURN_DENOMINATOR ** BigInt(remaining);
    let accruedSmall = 0;
    let categoryNumerator = 0n;
    for (const [c, cat] of CATEGORIES.entries()) {
      const row = card[cat];
      const sum = row.reduce((a, n) => a + (n ?? 0), 0);
      accruedSmall += sum;
      const positive = row.filter((v) => v > 0).length;
      const slots = open[c];
      const rowDen = FOCUS_TURN_DENOMINATOR ** BigInt(slots);
      const rule = BIG_POINT_RULES[cat];
      let rowQ;
      if (rule.type === 'sum') {
        const dist = rowDistributions[c][slots];
        const from = Math.max(0, rule.threshold - sum);
        rowQ = dist.slice(from).reduce((a, n) => a + n, 0n);
      } else if (rule.type === 'filled') {
        rowQ = positive + slots === NUM_COLUMNS
          ? (FOCUS_TURN_DENOMINATOR - focus[c][0]) ** BigInt(slots) : 0n;
      } else {
        if (rule.type !== 'perBalut') throw new Error('Unsupported category rule');
        rowQ = BigInt(positive) * rowDen;
        if (slots) rowQ += BigInt(slots) * (FOCUS_TURN_DENOMINATOR - focus[c][0]) *
          (FOCUS_TURN_DENOMINATOR ** BigInt(slots - 1));
      }
      categoryNumerator += rowQ * BigInt(rule.points) * (den / rowDen);
    }
    const key = open.join('');
    if (!bonusCache.has(key)) {
      const distribution = rowDistributions.reduce((dist, powers, c) =>
        convolve(dist, powers[open[c]]), [1n]);
      bonusCache.set(key, { distribution, shiftedBonus: new Map() });
    }
    const { distribution, shiftedBonus } = bonusCache.get(key);
    if (!shiftedBonus.has(accruedSmall)) {
      const q = distribution.reduce((sum, mass, n) =>
        sum + mass * BigInt(calcBonus(accruedSmall + n)), 0n);
      shiftedBonus.set(accruedSmall, q);
    }
    return categoryNumerator + shiftedBonus.get(accruedSmall);
  };
}

const openCounts = (card) => CATEGORIES.map((cat) => card[cat].filter((v) => v === null).length);

function categoryScoreValues(card, valueAfterScore) {
  return CATEGORIES.map((cat, c) => {
    if (!card[cat].includes(null)) return null;
    return new Map([...SPAN[c].scores].map((score) => {
      const row = card[cat].slice();
      row[getTargetColumn(card, cat, score)] = score;
      return [score, valueAfterScore({ ...card, [cat]: row })];
    }));
  });
}

function histogramStopValues(byCategory) {
  return SCORES.map((row) => {
    let best;
    for (let c = 0; c < row.length; c++) {
      if (!byCategory[c]) continue;
      const v = byCategory[c].get(row[c]);
      if (best === undefined || v > best) best = v;
    }
    return best;
  });
}

/**
 * Exact expected payoff of a restricted continuation: play one or two
 * adaptive turns, then assign each remaining slot its own independent
 * category-focused turn. Per-action values are feasible lower bounds,
 * not exact optimal values unless the adaptive window reaches terminal.
 */
export function evaluateFeasibleSchedule({
  scorecard, currentDice, rollsRemaining, adaptiveTurns = 1, withStopValues = false,
}) {
  if (withStopValues && rollsRemaining !== 1) throw new RangeError('Stop-value export requires one roll left');
  if (![1, 2].includes(adaptiveTurns)) throw new RangeError('Supported adaptive window is 1–2 turns');
  const remaining = validatePosition(scorecard, currentDice, rollsRemaining);
  if (remaining === 0) return { status: 'TERMINAL', totalBigPoints: Number(total(scorecard)), actions: [] };
  const horizon = Math.min(remaining, adaptiveTurns);
  const scheduledValue = newScheduleEvaluator();
  // Same board quotient as the original Bellman evaluator. Open slots,
  // category counts/subtotals and total Small Points determine the payoff
  // under the fixed schedule as well as future legal transitions.
  const scheduledMemo = new Map(), adaptiveMemo = new Map();
  function scheduled(card, slots) {
    if (slots === 0) return total(card);
    const key = boardKey(card);
    if (!scheduledMemo.has(key)) scheduledMemo.set(key, scheduledValue(card, slots, openCounts(card)));
    return scheduledMemo.get(key);
  }

  function afterPresentTurn(card) {
    if (horizon === 1) return scheduled(card, remaining - 1);
    const key = boardKey(card);
    if (adaptiveMemo.has(key)) return adaptiveMemo.get(key);
    const catValues = categoryScoreValues(card, (next) => scheduled(next, remaining - 2));
    const stop = histogramStopValues(catValues);
    const once = advance(stop.map((n) => n * D), stop);
    const twice = advance(stop.map((n) => n * D ** 2n), once);
    const value = twice.reduce((sum, n, j) => sum + n * FIRST[j], 0n);
    adaptiveMemo.set(key, value);
    return value;
  }

  const i = ROLL_INDEX.get(keyOf(currentDice));
  const scale = D ** BigInt(rollsRemaining);
  const byCategory = rollsRemaining ? categoryScoreValues(scorecard, afterPresentTurn) : null;
  const actions = stops(scorecard, i).map(({ next, ...action }) =>
    ({ ...action, lower: (byCategory ? byCategory[CATEGORIES.indexOf(action.category)].get(action.score) :
      afterPresentTurn(next)) * scale }));
  if (rollsRemaining) {
    const stop = histogramStopValues(byCategory);
    const continuation = rollsRemaining === 2 ? advance(stop.map((n) => n * D), stop) : stop;
    for (const j of VALID_HOLDS[i]) {
      const hold = HOLDS[j];
      actions.push({ id: hold.id, type: 'REROLL', held: hold.held.slice(), lower: chance(hold, continuation) });
    }
  }
  actions.sort((a, b) => a.lower === b.lower ? a.id.localeCompare(b.id) : a.lower > b.lower ? -1 : 1);
  return { status: remaining === horizon ? 'EXACT' : 'FEASIBLE_LOWER', remaining, horizon,
    denominator: FOCUS_TURN_DENOMINATOR ** BigInt(remaining - 1) * scale, actions,
    ...(withStopValues ? { stopValues: Object.fromEntries(byCategory.flatMap((values,c)=>
      values ? [...values].map(([score,q])=>['score:'+CATEGORIES[c]+':'+score,q]) : [])) } : {}) };
}

/**
 * Research-only opt-in: estimate selected scores with two fully adaptive
 * turns after this score, followed by the same feasible fixed schedule.
 * Values are lower bounds on the optimal game, not exact score gaps.
 */
export function evaluateThreeAdaptiveStopTable({scorecard, scoreIds}) {
  const remaining=validatePosition(scorecard,[1,2,3,4,5],0);
  if(remaining<3)throw new RangeError('Need at least three remaining turns');
  const scheduledValue=newScheduleEvaluator();
  const memo=[new Map(),new Map(),new Map()];
  function value(card,left,depth){
    if(left===0)return total(card);
    const key=boardKey(card),table=memo[depth];
    if(table.has(key))return table.get(key);
    let q;
    if(depth===0)q=scheduledValue(card,left,openCounts(card));
    else{
      const byCat=categoryScoreValues(card,next=>value(next,left-1,depth-1));
      const stop=histogramStopValues(byCat);
      const once=advance(stop.map(n=>n*D),stop);
      const twice=advance(stop.map(n=>n*D**2n),once);
      q=twice.reduce((s,n,j)=>s+n*FIRST[j],0n);
    }
    table.set(key,q);
    return q;
  }
  const scores=Object.fromEntries([...new Set(scoreIds)].map(id=>{
    const [,cat,scoreText]=id.split(':'),c=CATEGORIES.indexOf(cat),score=Number(scoreText);
    if(c<0||id!=='score:'+cat+':'+score||!SPAN[c].scores.has(score)||!scorecard[cat].includes(null))
      throw new RangeError('Illegal stop '+id);
    const row=scorecard[cat].slice();
    row[getTargetColumn(scorecard,cat,score)]=score;
    return [id,value({...scorecard,[cat]:row},remaining-1,2)];
  }));
  return {denominator:FOCUS_TURN_DENOMINATOR**BigInt(remaining-1),scores,
    states:memo.map(x=>x.size)};
}

// One-turn CDF envelope: optimize each score threshold separately. Different
// thresholds may favor different policies; the resulting distribution is a
// stochastic upper environment, not the distribution of a feasible policy.
export function optimisticTurnScoreMass(categories) {
  const idx=categories.map(c=>CATEGORIES.indexOf(c));
  if(!idx.length||idx.some(x=>x<0)) throw new RangeError('Need legal scoring categories');
  const bestScores=SCORES.map(row=>Math.max(...idx.map(i=>row[i])));
  const support=[...new Set(bestScores)].sort((a,b)=>a-b);
  const maxScore=support.at(-1),survival=Array(maxScore+2).fill(0n);
  for(const v of support){
    const stop=bestScores.map(n=>n>=v?1n:0n);
    const once=advance(stop.map(n=>n*D),stop);
    const twice=advance(stop.map(n=>n*D**2n),once);
    survival[v]=twice.reduce((a,n,i)=>a+n*FIRST[i],0n);
  }
  const result=Array(maxScore+1).fill(0n);
  support.forEach((v,i)=>{
    const mass=survival[v]-(i+1<support.length?survival[support[i+1]]:0n);
    if(mass<0n)throw Error('Non-monotone survival envelope');
    result[v]=mass;
  });
  if(result.reduce((a,b)=>a+b,0n)!==FOCUS_TURN_DENOMINATOR)throw Error('Invalid optimistic score mass');
  return result;
}

// Before the first roll, with two optional rerolls, for an arbitrary integer
// utility of the final hand. Utilities must have the same denominator.
export function optimalHandNumerator(utility) {
  const stop = SCORES.map(row => utility(row));
  const once = advance(stop.map(x => x * D), stop);
  const twice = advance(stop.map(x => x * D ** 2n), once);
  return twice.reduce((sum,x,i) => sum + x * FIRST[i], 0n);
}

// Reserve one Choice slot and one partner slot for the next two turns.
// Dedicated independent turns may be permuted, hence scheduling the other
// reserved slot second has exactly the ordinary convolution value.
export function reservedPairFloor(card, fallback) {
  const choice = CATEGORIES.indexOf('choice');
  const open = openCounts(card);
  if (!open[choice]) return fallback;
  const partner = open.findIndex((count,i) => count && i !== choice);
  if (partner < 0) return fallback;
  const scheduled = newScheduleEvaluator();
  const turnsAfter = open.reduce((a,b) => a+b,0)-1;
  function values(c) {
    const cat = CATEGORIES[c];
    const remaining = open.slice();
    remaining[c]--;
    return new Map([...SPAN[c].scores].map(score => {
      const row = card[cat].slice();
      row[getTargetColumn(card,cat,score)] = score;
      return [score,scheduled({...card,[cat]:row},turnsAfter,remaining)];
    }));
  }
  const first = values(choice), second = values(partner);
  const adaptive = optimalHandNumerator(scores =>
    max(first.get(scores[choice]),second.get(scores[partner])));
  return max(fallback,adaptive);
}
