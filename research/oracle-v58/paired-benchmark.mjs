import { eligibleChoice25 } from './choice25-stop-eligibility.mjs';
import { fileURLToPath } from 'node:url';
import { strict as assert } from 'node:assert';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calculateScore, calcTotals, getTargetColumn } from '../../src/logic/scoring.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { evaluate } from './action-bellman.mjs';

const empty = () => Object.fromEntries(CATEGORIES.map((cat) => [cat, Array(4).fill(null)]));
const phase = (turns) => turns >= 20 ? 'early' : turns >= 11 ? 'middle' : 'late';
const holdId = (held) => 'hold:' +
  Array.from({ length: 6 }, (_, i) => held.filter((die) => die === i + 1).length).join('');
const actionId = (a) => a.type === 'SCORE_NOW' ?
  'score:' + a.category + ':' + (a.smallPoints ?? a.score) : holdId(a.held);

function rng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x9e3779b9) >>> 0;
    let x = state;
    x = Math.imul(x ^ (x >>> 16), 0x21f0aaad);
    x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
    return (x ^ (x >>> 15)) >>> 0;
  };
}

export function fairRollStream(seed) {
  const next = rng(seed);
  const fairDie = () => {
    let n;
    do { n = next(); } while (n >= 4294967292);
    return n % 6 + 1;
  };
  return Array.from({ length: 28 }, () => Array.from({ length: 3 }, () =>
    Array.from({ length: 5 }, fairDie)));
}

// Use the same innovation for each (turn, roll number, die position), even
// when the engines choose different holds or stop at different roll numbers.
export function applyReroll(current, held, innovation) {
  const remaining = held.slice();
  assert(held.length < 5, 'reroll must release at least one die');
  const next = current.map((die, i) => {
    const j = remaining.indexOf(die);
    if (j === -1) return innovation[i];
    remaining.splice(j, 1);
    return die;
  });
  assert.equal(remaining.length, 0, 'hold must be a submultiset of the current dice');
  return next;
}

const firstMaximum = (actions, value) =>
  actions.reduce((best, action) => best === null || value(action) > value(best) ? action : best, null);

export function play(stream, mode, traceShared, tailTurns = 2, deepSolver, schedulePolicy, preTailChoice, { scratchToPositive = false, lastHold = false, earlyScore = false, straightScratch = false, jointMidScratch = false, choiceStop = false, openingChoice, shortExactSolver } = {}) {
  assert(Number.isInteger(tailTurns) && tailTurns >= 1 && tailTurns <= (deepSolver ? 10 : 4));
  const schedulePhase = mode === 'mid-experiment' ? 'middle' : mode === 'early-experiment' ? 'early' : null;
  assert(mode === 'v1' || mode === 'exact-tail' || (schedulePhase && schedulePolicy));
  assert(!(preTailChoice || openingChoice || shortExactSolver) || mode === 'exact-tail');
  assert(!shortExactSolver || typeof shortExactSolver === 'function');
  assert([scratchToPositive, lastHold, earlyScore, straightScratch, jointMidScratch, choiceStop].filter(Boolean).length <= 1);
  assert(!(scratchToPositive || lastHold || earlyScore || straightScratch || jointMidScratch || choiceStop) || (preTailChoice && tailTurns === 7));
  let aligned = true;
  let scorecard = empty();
  const phases = {};
  const exactComparisons = {};
  const deepRoutes = {};
  const planComparisons = {};
  const scheduleComparisons = {};
  const trace = [];
  for (let t = 0; t < 28; t++) {
    const turnsRemaining = 28 - t;
    let currentDice = stream[t][0];
    const label = phase(turnsRemaining);
    const metrics = phases[label] ??= { decisions: 0, exact: 0, v1Fallback: 0,
      strictOverrides: 0, exactAdvantageSum: 0, scratches: 0, scored: 0, rerolls: 0 };
    for (let step = 0; step < 3; step++) {
      const rollsRemaining = 2 - step;
      const position = { scorecard, currentDice, rollsRemaining, turnsRemaining };
      let v1;
      if ((mode === 'exact-tail' && turnsRemaining > tailTurns && aligned) ||
          (schedulePhase === 'middle' && label === 'early')) {
        const baseline = traceShared[t][step];
        assert.deepEqual(baseline.dice, currentDice);
        v1 = baseline.action;
      } else {
        v1 = recommend(position).actions[0];
      }
      assert(v1, 'v1 must return a legal move');
      metrics.decisions++;
      let action = v1;
      if (mode === 'exact-tail' && turnsRemaining <= tailTurns) {
        const deep = turnsRemaining > 4 ? deepSolver(position) : null;
        if (deep) {
          assert(['EXACT', 'STATE_LIMIT', 'TIMEOUT', 'SKIPPED', 'OPTIMAL_SET'].includes(deep.status));
          const row = deepRoutes[turnsRemaining + ':' + rollsRemaining] ??= {
            exact: 0, stateLimit: 0, timeout: 0, skipped: 0, maxSolverMs: 0, maxStates: 0,
          };
          if (deep.status === 'OPTIMAL_SET') {
            assert(turnsRemaining >= 8 && rollsRemaining < 2);
            row.plan = (row.plan ?? 0) + 1;
          } else if (deep.status === 'EXACT') {
            row.exact++;
            row.maxSolverMs = Math.max(row.maxSolverMs, deep.solverMs);
            row.maxStates = Math.max(row.maxStates, deep.states);
          } else if (deep.status === 'STATE_LIMIT') row.stateLimit++;
          else if (deep.status === 'TIMEOUT') row.timeout++;
          else row.skipped++;
        }
        const short = !deep && shortExactSolver ? shortExactSolver(position) : null;
        if (short) assert.equal(short.status, 'EXACT');
        const out = deep ?? short ?? evaluate({ ...position, lookahead: Math.min(tailTurns, 4) });
        if (out.status === 'OPTIMAL_SET') {
          // A cached whole-turn plan contains exact optimal action IDs, not
          // counterfactual Q values for non-optimal actions.
          assert(out.moves.length);
          const kind = v1.type === 'REROLL' ? 'reroll' : (v1.smallPoints ?? v1.score) === 0 ? 'scratch' : 'score';
          const row = planComparisons[turnsRemaining + ':' + rollsRemaining + ':' + kind] ??= {
            decisions: 0, overrides: 0,
          };
          row.decisions++;
          metrics.exact++;
          if (!out.moves.some((a) => actionId(a) === actionId(v1))) {
            action = out.moves[0];
            row.overrides++;
            metrics.strictOverrides++;
          }
        } else if (out.status !== 'EXACT') {
          assert(deep, 'only a skipped or budget-limited deep solve may fall back');
          metrics.v1Fallback++;
        } else {
          const baselineQ = out.actions.find((a) => a.id === actionId(v1));
          assert(baselineQ, 'v1 action missing from exact action set: ' + actionId(v1));
          const best = firstMaximum(out.actions, (a) => a.lower);
          assert(best.lower >= baselineQ.lower);
          metrics.exact++;
          const kind = baselineQ.type === 'REROLL' ? 'reroll' : baselineQ.score === 0 ? 'scratch' : 'score';
          const stratum = exactComparisons[turnsRemaining + ':' + kind] ??= {
            decisions: 0, overrides: 0, regretSum: 0, maxRegret: 0,
          };
          stratum.decisions++;
          const regret = Number(best.lower - baselineQ.lower) / Number(out.denominator);
          if (best.lower > baselineQ.lower) {
            action = best;
            metrics.strictOverrides++;
            metrics.exactAdvantageSum += regret;
            stratum.overrides++;
            stratum.regretSum += regret;
            stratum.maxRegret = Math.max(stratum.maxRegret, regret);
          }
        }
      } else if (mode === 'exact-tail') {
        metrics.v1Fallback++;
      }
      if (schedulePhase === label) {
        const out = schedulePolicy(position);
        assert.equal(out.status, 'FEASIBLE_LOWER');
        const baseline = out.actions.find(({ id }) => id === actionId(v1));
        assert(baseline, 'V1 action not in schedule action set');
        const best = firstMaximum(out.actions, (a) => a.lower);
        const kind = baseline.type === 'REROLL' ? 'reroll' : baseline.score === 0 ? 'scratch' : 'score';
        const row = scheduleComparisons[turnsRemaining + ':' + kind] ??= { decisions: 0, overrides: 0 };
        row.decisions++;
        if (best.lower > baseline.lower) { action = best; row.overrides++; }
      }
      const scratchWindow = turnsRemaining >= 8 && turnsRemaining <= 10 && rollsRemaining === 0;
      const selectionWindow = choiceStop ? eligibleChoice25(position,v1) : lastHold ? turnsRemaining === 8 && rollsRemaining === 1 :
        straightScratch ? turnsRemaining === 12 && rollsRemaining === 0 :
        scratchToPositive ? scratchWindow : label === 'middle' || (earlyScore && label === 'early');
      if (preTailChoice && selectionWindow && turnsRemaining > tailTurns) {
        const picked = preTailChoice(position, v1);
        if (picked) {
          if (choiceStop) {
            assert.equal(actionId(picked), 'score:choice:25');
          } else if (lastHold) {
            assert.equal(picked.type, 'REROLL');
            assert.equal(v1.type, 'REROLL');
          } else {
            assert.equal(picked.type, 'SCORE_NOW');
            assert.equal(v1.type, 'SCORE_NOW');
            const scratchOverride = straightScratch || (jointMidScratch &&
              actionId(v1) === 'score:straight:0' && actionId(picked) === 'score:balut:0');
            if (scratchOverride) {
              assert.equal(turnsRemaining, 12); assert.equal(rollsRemaining, 0);
              assert.equal(actionId(v1), 'score:straight:0');
              assert.equal(actionId(picked), 'score:balut:0');
            } else assert((picked.smallPoints ?? picked.score) > 0);
            if (scratchToPositive || scratchOverride) assert.equal(v1.smallPoints ?? v1.score, 0);
            else assert((v1.smallPoints ?? v1.score) > 0);
          }
          assert.notEqual(actionId(picked),actionId(v1));
          action = picked;
          aligned = false;
        }
      }
      if (openingChoice && t === 0) {
        const picked = openingChoice(position);
        assert(picked);
        if (actionId(picked) !== actionId(v1)) aligned = false;
        action = picked;
      }
      (trace[t] ??= []).push({ dice: currentDice.slice(), id: actionId(action), action });
      if (action.type === 'SCORE_NOW') {
        const cat = action.category;
        const score = calculateScore(cat, currentDice) ?? 0;
        assert.equal(score, action.smallPoints ?? action.score);
        const col = getTargetColumn(scorecard, cat, score);
        assert(col >= 0);
        const row = scorecard[cat].slice();
        row[col] = score;
        scorecard = { ...scorecard, [cat]: row };
        metrics.scored++;
        if (!score) metrics.scratches++;
        break;
      }
      assert.equal(action.type, 'REROLL');
      assert(rollsRemaining > 0);
      metrics.rerolls++;
      currentDice = applyReroll(currentDice, action.held, stream[t][step + 1]);
    }
  }
  assert(CATEGORIES.every((cat) => scorecard[cat].every((x) => x !== null)));
  return { ...calcTotals(scorecard), phases, trace, exactComparisons, deepRoutes, scheduleComparisons, planComparisons };
}

export function summarize(values) {
  const n = values.length;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const se = n < 2 ? null :
    Math.sqrt(values.reduce((acc, d) => acc + (d - mean) ** 2, 0) / (n - 1) / n);
  return { mean, min: Math.min(...values), max: Math.max(...values),
    approx95: se === null || se === 0 ? null : [mean - 1.96 * se, mean + 1.96 * se] };
}

export function pairedBenchmark(games, seedBase, tailTurns = 2) {
  assert(Number.isInteger(games) && games > 0 && games <= 5000);
  assert(Number.isInteger(seedBase) && seedBase >= 0 && seedBase + games <= 2 ** 32);
  const started = performance.now();
  const pairs = [];
  const metrics = { v1: {}, exactTailHybrid: {} };
  const exactComparisons = {};
  for (let g = 0; g < games; g++) {
    const seed = seedBase + g;
    const stream = fairRollStream(seed);
    const baseline = play(stream, 'v1');
    const hybrid = play(stream, 'exact-tail', baseline.trace, tailTurns);
    assert.deepEqual(baseline.trace.slice(0, 28 - tailTurns).map((turn) => turn.map(({ id }) => id)),
      hybrid.trace.slice(0, 28 - tailTurns).map((turn) => turn.map(({ id }) => id)),
      'pre-tail play should be identical');
    pairs.push({ seed, v1: baseline.totalBig, hybrid: hybrid.totalBig,
      delta: hybrid.totalBig - baseline.totalBig });
    for (const [key, values] of Object.entries(hybrid.exactComparisons)) {
      const row = exactComparisons[key] ??= { decisions: 0, overrides: 0, regretSum: 0, maxRegret: 0 };
      for (const k of ['decisions', 'overrides', 'regretSum']) row[k] += values[k];
      row.maxRegret = Math.max(row.maxRegret, values.maxRegret);
    }
    for (const [arm, game] of [['v1', baseline], ['exactTailHybrid', hybrid]]) {
      for (const [p, entry] of Object.entries(game.phases)) {
        const totals = metrics[arm][p] ??= {};
        for (const [k, n] of Object.entries(entry)) totals[k] = (totals[k] ?? 0) + n;
      }
    }
  }
  return { experiment: 'Exact 1–' + tailTurns + ' turn tail only; v1 fallback elsewhere',
    games, seedBase, tailTurns,
    deltaBigPoints: summarize(pairs.map((p) => p.delta)),
    wins: pairs.filter((p) => p.delta > 0).length,
    ties: pairs.filter((p) => p.delta === 0).length,
    losses: pairs.filter((p) => p.delta < 0).length,
    metrics, exactComparisons, elapsedMs: Math.round(performance.now() - started), pairs };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [games = '32', base = '580200', tail = '2'] = process.argv.slice(2);
  console.log(JSON.stringify(pairedBenchmark(Number(games), Number(base), Number(tail)), null, 2));
}

