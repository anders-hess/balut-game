import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { actionId, suffixScore } from './rollout-screen.mjs';
import { legalScratchIds, scratch } from './scratch-audit.mjs';
import { contrast } from './scratch-score-contrast.mjs';

export const DESIGN = Object.freeze({ seedStart: 640000, seedStop: 640500,
  quotaPerTurn: 8, turns: Object.freeze([8, 9, 10]), stateCap: 100000, timeoutMs: 12000 });
const positiveScore = a => a?.type === 'SCORE_NOW' && (a.smallPoints ?? a.score) > 0;
const inWindow = p => DESIGN.turns.includes(p.turnsRemaining) && p.rollsRemaining === 0;
const top = moves => moves.slice().sort((a,b) => a.lower === b.lower ? a.id.localeCompare(b.id) : a.lower > b.lower ? -1 : 1)[0];

// Frozen before evaluating holdout. Strict two-turn lower-bound margin, with no tuning.
export function chooseScratchSwitch(position, baseline, moves) {
  if (!inWindow(position) || !scratch(baseline)) return null;
  const z = top(moves.filter(scratch)), p = top(moves.filter(positiveScore));
  if (!z || !p) return null;
  return { nominations: { scratch: z.id, positive: p.id }, wouldSwitch: p.lower > z.lower };
}

function collect() {
  const strata = new Map(DESIGN.turns.map(turns => [turns, []]));
  for (let seed = DESIGN.seedStart; seed < DESIGN.seedStop && [...strata.values()].some(xs => xs.length < DESIGN.quotaPerTurn); seed++) {
    const stream = fairRollStream(seed);
    const opening = { turnsRemaining: 28, rollsRemaining: 2, currentDice: stream[0][0],
      scorecard: Object.fromEntries(CATEGORIES.map(c => [c, Array(4).fill(null)])) };
    suffixScore(opening, fastV1Guide(opening), stream, fastV1Guide, (position, action) => {
      if (!inWindow(position) || !scratch(action)) return;
      const stratum = strata.get(position.turnsRemaining);
      if (stratum.length >= DESIGN.quotaPerTurn) return;
      const zeros = legalScratchIds(position).length;
      const slots = CATEGORIES.filter(category => position.scorecard[category].includes(null)).length;
      if (zeros > 0 && zeros < slots) stratum.push({ seed, position, baseline: actionId(action) });
    });
  }
  assert([...strata.values()].every(xs => xs.length === DESIGN.quotaPerTurn));
  return [...strata.values()].flat();
}

function validate(binary) {
  const frozen = collect().map(row => {
    const { baseline, position } = row;
    assert.equal(baseline, actionId(recommend(position).actions[0]));
    const out = evaluateFeasibleSchedule({ ...position, adaptiveTurns: 2 });
    const base = out.actions.find(a => a.id === baseline);
    assert(scratch(base));
    const gate = chooseScratchSwitch(position, base, out.actions);
    assert(gate);
    return { ...row, gate, out };
  });
  return frozen.map(({ out, ...row }) => {
    const { position, gate, baseline } = row;
    const ex = nativeProbe(binary, position, DESIGN.stateCap, DESIGN.timeoutMs, { maxTurns: 10 });
    if (process.env.ORACLE_PROGRESS) console.error(position.turnsRemaining, row.seed, gate.wouldSwitch, ex.status);
    if (!ex.actions) return { ...row, status: ex.status };
    assert.equal(out.denominator, ex.denominator);
    assert(out.actions.every(a => a.lower <= ex.actions[a.id]));
    const { familyMargin, v1Regret, challengerDelta, challengerRegret, ...labels } =
      contrast(ex.actions, baseline, gate.nominations);
    const chosenGain = gate.wouldSwitch ? challengerDelta : 0n;
    const remain = v1Regret - chosenGain;
    const bp = n => Number(n) / Number(ex.denominator);
    return { ...row, status: ex.status, states: ex.states, exact: {
      ...labels, familyMarginBP: bp(familyMargin), v1RegretBP: bp(v1Regret),
      challengerDeltaBP: bp(challengerDelta), challengerRegretBP: bp(challengerRegret),
      gateGainBP: bp(chosenGain), gateRegretBP: bp(remain),
      gateGainSign: chosenGain > 0n ? 1 : chosenGain < 0n ? -1 : 0,
    } };
  });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  assert(process.argv[2]);
  const start = performance.now(), rows = validate(process.argv[2]);
  console.log(JSON.stringify({ design: DESIGN, rows, elapsedMs: Math.round(performance.now()-start) }, null, 2));
}
