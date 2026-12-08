import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calcTotals, calculateScore, getTargetColumn } from '../../src/logic/scoring.js';
import { evaluate } from './action-bellman.mjs';
import { fairRollStream, play } from './paired-benchmark.mjs';

const freshCard = () => Object.fromEntries(CATEGORIES.map((cat) => [cat, Array(4).fill(null)]));
const positive = (row) => row.filter((v) => v > 0).length;
const epsilon = 1e-10; // only a comparison tolerance, not a proved rounding-error bound
const qNumber = (n, denominator) => Number(n) / Number(denominator);

export function nativeProbe(binary, position, stateCap, timeoutMs, { maxTurns = 7, withPlan = false, withStopValues = false, beforeRoll = false, researchLargeStateCap = false, researchFrontierStateCap = false } = {}) {
  assert([7, 10, 11, 12, 13, 14, 15].includes(maxTurns));
  assert(typeof withPlan === 'boolean' && typeof withStopValues === 'boolean');
  if (withStopValues) assert(position.rollsRemaining === 1 || (withPlan && position.rollsRemaining === 2),
    'score-value export requires a single reroll or an explicit whole-turn plan');
  if (withPlan) assert.equal(position.rollsRemaining, 2, 'whole-turn plan requires first roll');
  assert(typeof beforeRoll === 'boolean');
  if (beforeRoll) assert.equal(position.rollsRemaining, 2, 'pre-roll value requires first-roll stage');
  assert(typeof researchLargeStateCap === 'boolean');
  if (researchLargeStateCap) assert([12, 13].includes(maxTurns), 'large cap only for frozen 12–13-turn research');
  assert(typeof researchFrontierStateCap === 'boolean');
  if (researchFrontierStateCap) assert([13, 14, 15].includes(maxTurns) && !researchLargeStateCap,
    'frontier cap only for separate frozen 13–15-turn research');
  const maxStates = researchFrontierStateCap ? 3_000_000 : researchLargeStateCap ? (maxTurns === 13 ? 2_000_000 : 1_500_000) : 1_000_000;
  assert(Number.isInteger(stateCap) && stateCap >= 1 && stateCap <= maxStates);
  assert(Number.isInteger(timeoutMs) && timeoutMs > 0);
  // This also validates the scorecard and gives the independent legal action set.
  const bounds = evaluate({ ...position, lookahead: 1 });
  assert(bounds.remaining >= 1 && bounds.remaining <= maxTurns, 'position outside native probe turn budget');
  const { scorecard, currentDice, rollsRemaining } = position;
  const { totalSmall, categoryTotals } = calcTotals(scorecard);
  const args = [
    ...CATEGORIES.map((cat) => scorecard[cat].filter((v) => v === null).length),
    ...['fours', 'fives', 'sixes', 'choice'].map((cat) => categoryTotals[cat]),
    ...['straight', 'fullHouse', 'balut'].map((cat) => positive(scorecard[cat])),
    totalSmall, ...currentDice, rollsRemaining, stateCap,
  ].map(String);
  const result = spawnSync(binary, args, { encoding: 'utf8', timeout: timeoutMs, maxBuffer: (withPlan ? 512 : 128) * 1024 });
  if (result.error?.code === 'ETIMEDOUT') return { status: 'TIMEOUT' };
  if (result.error) throw result.error;
  const stderr = result.stderr.trim().split('\n');
  const peak = stderr.at(-1)?.match(/^ORACLE_PEAK_RSS_KIB=([1-9]\d*)$/);
  if (peak) stderr.pop();
  const resource = peak ? { peakRSSKiB: Number(peak[1]) } : {};
  if (result.status === 3 && stderr.join('\n') === 'EXACT_RESOURCE_LIMIT_NO_FALLBACK') {
    return { status: 'STATE_LIMIT', ...resource };
  }
  assert.equal(result.status, 0, result.stderr || String(result.signal));
  const raw = JSON.parse(result.stdout);
  assert.equal(raw.remaining, bounds.remaining);
  assert(Number.isInteger(raw.states) && raw.states >= 0 && raw.states <= stateCap);
  assert(Number.isFinite(raw.seconds) && raw.seconds >= 0);
  const rename = (id) => id.replace(/^score:(\d):/, (_, n) => 'score:' + CATEGORIES[Number(n)] + ':');
  const expectedIds = bounds.actions.map(({ id }) => id).sort();
  if (raw.status === 'EXACT_INTEGER') {
    assert.match(raw.denominator, /^[1-9]\d*$/);
    const denominator = BigInt(raw.denominator);
    assert.equal(denominator, 7776n ** BigInt(3 * (bounds.remaining - 1) + rollsRemaining));
    const actions = Object.fromEntries(Object.entries(raw.numerators).map(([id, q]) => {
      assert.match(q, /^-?(0|[1-9]\d*)$/);
      return [rename(id), BigInt(q)];
    }));
    assert.deepEqual(Object.keys(actions).sort(), expectedIds);
    for (const { id, lower, upper } of bounds.actions) {
      const q = actions[id] * bounds.denominator;
      assert(q >= lower * denominator && q <= upper * denominator,
        'integer value outside independent bounds: ' + id);
    }
    let stopValues;
    if (withStopValues) {
      assert(raw.finalScoreValues && typeof raw.finalScoreValues === 'object');
      stopValues = Object.fromEntries(Object.entries(raw.finalScoreValues).map(([id,q]) => {
        assert.match(id, /^score:[0-6]:[0-9]{1,2}$/);
        assert.match(q, /^-?(0|[1-9]\d*)$/);
        const [,cat] = id.split(':');
        assert(scorecard[CATEGORIES[Number(cat)]].includes(null));
        return [rename(id),BigInt(q)];
      }));
      for (const id of expectedIds.filter(id=>id.startsWith('score:'))) {
        assert.equal(stopValues[id]*7776n**BigInt(rollsRemaining),actions[id]);
      }
    }
    if (raw.constantStates !== undefined) assert(Number.isInteger(raw.constantStates) &&
      raw.constantStates >= 0 && raw.constantStates <= raw.states);
    let turnStart;
    if (beforeRoll) {
      assert.match(raw.beforeRollNumerator, /^-?(0|[1-9]\d*)$/);
      assert.match(raw.beforeRollDenominator, /^[1-9]\d*$/);
      const n = BigInt(raw.beforeRollNumerator), d = BigInt(raw.beforeRollDenominator);
      assert.equal(d, denominator * 7776n);
      turnStart = { numerator: n, denominator: d };
    }
    return { status: 'SOLVED_INTEGER', states: raw.states, solverMs: raw.seconds * 1000, ...resource,
      ...(raw.constantStates === undefined ? {} : { constantStates: raw.constantStates }),
      ...(raw.phases === undefined ? {} : { phases: raw.phases }),
      denominator, actions, ...(turnStart ? { turnStart } : {}), ...(withPlan ? { laterRolls: raw.laterRolls } : {}),
      ...(withStopValues ? { stopValues } : {}) };
  }
  assert(!withPlan && !withStopValues && !beforeRoll, 'value and plan export require integer solver');
  assert.equal(raw.status, 'EXACT_FLOAT64');
  const actions = Object.fromEntries(Object.entries(raw.actions).map(([id, q]) => [rename(id), q]));
  assert.deepEqual(Object.keys(actions).sort(), expectedIds);
  for (const { id, lower, upper } of bounds.actions) {
    const q = actions[id];
    assert(Number.isFinite(q) && q + epsilon >= qNumber(lower, bounds.denominator) &&
      q - epsilon <= qNumber(upper, bounds.denominator), 'value outside independent bounds: ' + id);
  }
  assert.equal(raw.value, Math.max(...Object.values(actions)));
  return { status: 'SOLVED_FLOAT64', states: raw.states, solverMs: raw.seconds * 1000, actions };
}

// Replay the actual V1 decisions to produce valid, unaltered scorecards.
// Use the first decision of each selected turn; no selection on later outcome.
export function samplePositions(seed, trace) {
  let scorecard = freshCard();
  const checkpoints = [];
  for (let t = 0; t < 28; t++) {
    const remaining = 28 - t;
    if (remaining <= 7 && remaining >= 4) {
      const first = trace[t][0];
      checkpoints.push({ seed, remaining, position: { scorecard,
        currentDice: first.dice, rollsRemaining: 2 }, v1Action: first.id });
    }
    const last = trace[t].at(-1);
    const cat = last.action.category;
    assert.equal(last.action.type, 'SCORE_NOW');
    const score = calculateScore(cat, last.dice) ?? 0;
    const column = getTargetColumn(scorecard, cat, score);
    const row = scorecard[cat].slice();
    assert(column >= 0);
    row[column] = score;
    scorecard = { ...scorecard, [cat]: row };
  }
  assert(CATEGORIES.every((cat) => scorecard[cat].every((v) => v !== null)));
  return checkpoints;
}

function summary(rows) {
  return Object.fromEntries([4, 5, 6, 7].map((n) => {
    const group = rows.filter(({ remaining }) => remaining === n);
    const solved = group.filter(({ optimized }) => optimized.status === 'SOLVED_FLOAT64');
    return [n, { positions: group.length, solved: solved.length,
      timeout: group.filter(({ optimized }) => optimized.status === 'TIMEOUT').length,
      stateLimit: group.filter(({ optimized }) => optimized.status === 'STATE_LIMIT').length,
      strictNumericalImprovements: solved.filter(({ v1Regret }) => v1Regret > epsilon).length,
      maxImprovement: solved.length ? Math.max(...solved.map(({ v1Regret }) => v1Regret)) : null,
      maxSolvedStates: solved.length ? Math.max(...solved.map(({ optimized }) => optimized.states)) : null,
      maxSolverMs: solved.length ? Math.round(Math.max(...solved.map(({ optimized }) => optimized.solverMs))) : null }];
  }));
}

export function experiment(optimized, baseline, games, seedBase, stateCap, timeoutMs, retryCap = 0) {
  assert(retryCap === 0 || (Number.isInteger(retryCap) && retryCap > stateCap && retryCap <= 1_000_000));
  assert(Number.isInteger(games) && games >= 1 && games <= 100);
  assert(Number.isInteger(seedBase) && seedBase >= 0 && seedBase + games <= 2 ** 32);
  const rows = [];
  for (let i = 0; i < games; i++) {
    const seed = seedBase + i;
    const trace = play(fairRollStream(seed), 'v1').trace;
    for (const { remaining, position, v1Action } of samplePositions(seed, trace)) {
      const { actions, ...run } = nativeProbe(optimized, position, stateCap, timeoutMs);
      const entry = { seed, remaining, dice: position.currentDice, v1Action, optimized: run };
      if (actions) {
        const bestQ = Math.max(...Object.values(actions));
        assert(v1Action in actions);
        entry.v1Regret = bestQ - actions[v1Action];
        entry.numericalTop = Object.keys(actions).filter((id) => bestQ - actions[id] <= epsilon);
      }
      if (retryCap && run.status === 'STATE_LIMIT') {
        const { actions: retryActions, ...retry } = nativeProbe(optimized, position, retryCap, timeoutMs);
        entry.retry = retry;
        if (retryActions) {
          const bestQ = Math.max(...Object.values(retryActions));
          assert(v1Action in retryActions);
          entry.retryV1Regret = bestQ - retryActions[v1Action];
        }
      }
      if (remaining === 4) {
        const original = nativeProbe(baseline, position, stateCap, timeoutMs);
        entry.original = { status: original.status };
        if (original.actions && actions) {
          assert.deepEqual(actions, original.actions, 'hold reuse changed Float64 action values');
          assert.equal(run.states, original.states);
          entry.original.solverMs = original.solverMs;
          entry.bitIdenticalActions = Object.keys(actions).length;
        }
        // Short-horizon exact integer validation is a distinct implementation.
        if (actions) {
          const exact = evaluate({ ...position, lookahead: 4 });
          assert.equal(exact.status, 'EXACT');
          entry.bigIntMaxError = Math.max(...exact.actions.map(({ id, lower }) =>
            Math.abs(actions[id] - qNumber(lower, exact.denominator))));
          assert(entry.bigIntMaxError <= epsilon);
        }
      }
      rows.push(entry);
    }
  }
  return { games, seedBase, stateCap, timeoutMs, retryCap, summary: summary(rows),
    retries: rows.filter((entry) => entry.retry).map(({ seed, remaining, retry, retryV1Regret }) =>
      ({ seed, remaining, ...retry, v1Regret: retryV1Regret })), rows };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [optimized, baseline, games = '8', seed = '582000', cap = '50000', timeout = '12000', retry = '200000'] =
    process.argv.slice(2);
  assert(optimized && baseline, 'provide optimized and baseline native binaries');
  console.log(JSON.stringify(experiment(optimized, baseline, Number(games),
    Number(seed), Number(cap), Number(timeout), Number(retry)), null, 2));
}
