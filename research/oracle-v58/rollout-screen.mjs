import assert from 'node:assert/strict';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calculateScore, calcTotals, getTargetColumn } from '../../src/logic/scoring.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { applyReroll, fairRollStream, summarize } from './paired-benchmark.mjs';

export const actionId = (a) => a.type === 'SCORE_NOW'
  ? 'score:' + a.category + ':' + (a.smallPoints ?? a.score)
  : 'hold:' + Array.from({ length: 6 }, (_, j) => a.held.filter((x) => x === j + 1).length).join('');

const v1 = (position) => recommend(position).actions[0];

export function applyScore(card, dice, action) {
  assert.equal(action.type, 'SCORE_NOW');
  const cat = action.category;
  assert(CATEGORIES.includes(cat));
  const score = calculateScore(cat, dice) ?? 0;
  assert.equal(score, action.smallPoints ?? action.score);
  const col = getTargetColumn(card, cat, score);
  assert(col >= 0);
  const row = card[cat].slice();
  row[col] = score;
  return { ...card, [cat]: row };
}

export function suffixScore(root, forced, innovations, continuation = v1, onDecision) {
  const scorecard = replayUntil(root, forced, innovations, 0, continuation, onDecision);
  assert(CATEGORIES.every((cat) => scorecard[cat].every((x) => x !== null)));
  return calcTotals(scorecard).totalBig;
}

// Return the scorecard before any dice have been rolled on the boundary turn.
export function suffixBoundary(root, forced, innovations, tailTurns, continuation = v1) {
  assert(Number.isInteger(tailTurns) && tailTurns >= 1 && tailTurns < root.turnsRemaining);
  return replayUntil(root, forced, innovations, tailTurns, continuation);
}

function replayUntil(root, forced, innovations, tailTurns, continuation, onDecision) {
  let scorecard = root.scorecard;
  const start = 28 - root.turnsRemaining;
  let first = true;
  for (let t = start; t < 28 - tailTurns; t++) {
    assert(t >= 0 && t < 28);
    let dice = t === start ? root.currentDice : innovations[t][0];
    const startStep = t === start ? 2 - root.rollsRemaining : 0;
    for (let j = startStep; j < 3; j++) {
      const rollsRemaining = 2 - j;
      const position = { scorecard, currentDice: dice, rollsRemaining, turnsRemaining: 28 - t };
      const action = first ? forced : continuation(position);
      first = false;
      assert(action);
      onDecision?.(position, action);
      if (action.type === 'SCORE_NOW') {
        scorecard = applyScore(scorecard, dice, action);
        break;
      }
      assert.equal(action.type, 'REROLL');
      assert(rollsRemaining > 0);
      dice = applyReroll(dice, action.held, innovations[t][j + 1]);
    }
  }
  assert(!first);
  return scorecard;
}

function memoV1(guide) {
  const cache = new Map();
  return (position) => {
    // Preserve dice order and actual scorecard layout, including V1's ties.
    const key = position.currentDice.join('') + ':' + position.rollsRemaining + ':' +
      CATEGORIES.map((cat) => position.scorecard[cat].join(',')).join('|');
    if (!cache.has(key)) cache.set(key, guide(position));
    return cache.get(key);
  };
}

export function pairedRollouts(position, baseline, challenger, n, seedBase, guide = v1) {
  assert(Number.isInteger(n) && n >= 2 && n <= 1024);
  assert(Number.isInteger(seedBase) && seedBase >= 0 && seedBase + n <= 2 ** 32);
  assert(Number.isInteger(position.rollsRemaining) && position.rollsRemaining >= 0 && position.rollsRemaining <= 2);
  assert.equal(position.turnsRemaining,
    CATEGORIES.reduce((s, cat) => s + position.scorecard[cat].filter((x) => x === null).length, 0));
  const continuation = memoV1(guide);
  const pairs = [];
  for (let i = 0; i < n; i++) {
    const innovation = fairRollStream(seedBase + i);
    const a = suffixScore(position, baseline, innovation, continuation);
    const b = suffixScore(position, challenger, innovation, continuation);
    pairs.push({ baseline: a, challenger: b, delta: b - a });
  }
  return { n, seedBase, ...summarize(pairs.map(({ delta }) => delta)), pairs };
}

export function rolloutScreen(position, n, seedBase, guide = v1) {
  const start = performance.now();
  const out = evaluateFeasibleSchedule({ ...position, adaptiveTurns: 2 });
  const baseId = actionId(v1(position));
  const baseline = out.actions.find(({ id }) => id === baseId);
  assert(baseline, 'missing legal V1 action');
  const best = out.actions[0];
  if (best.lower === baseline.lower) {
    return { status: 'NO_CHALLENGER', baseline, challenger: null, chosen: baseline, ms: performance.now() - start };
  }
  // Selection uses only the fixed schedule, never the rollout dice. Both
  // finalists run the same unmodified V1 policy after the forced root move.
  const paired = pairedRollouts(position, baseline, best, n, seedBase, guide);
  const choose = paired.mean >= 0.1 && (paired.approx95?.[0] ?? -Infinity) > 0;
  return { status: choose ? 'ESTIMATED_OVERRIDE' : 'KEEP_V1',
    baseline, challenger: best, chosen: choose ? best : baseline, paired, ms: performance.now() - start };
}
