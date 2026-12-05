import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { bpivScoreNow } from '../../src/logic/oracle/bpiv.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { bpivRerollAllHolds } from '../../src/logic/oracle/recursion.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { probesForSeed } from './extended-tail-probe.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { actionId } from './rollout-screen.mjs';

export const kind = (id) => id.startsWith('hold:') ? 'reroll' : id.endsWith(':0') ? 'scratch' : 'score';
export function rankV1(p) {
  const pos = CATEGORIES.flatMap((cat) => {
    const scored = bpivScoreNow(cat, p.currentDice, p.scorecard, p.turnsRemaining);
    return scored ? [{ id: 'score:' + cat + ':' + scored.smallPoints, bpiv: scored.bpiv }] : [];
  });
  const held = p.rollsRemaining ? bpivRerollAllHolds(p.currentDice, p.rollsRemaining, p.scorecard, p.turnsRemaining)
    .map((r) => ({ id: actionId({ ...r, type: 'REROLL' }), bpiv: r.bpiv })) : [];
  return [...pos, ...held].sort((a,b) => b.bpiv - a.bpiv).map(({ id }) => id);
}

export function nominees(v1, feasible) {
  assert.deepEqual([...v1].sort(), [...feasible].sort());
  assert.equal(new Set(v1).size, v1.length);
  const base = v1[0];
  const v1Alt = v1.slice(1);
  const lowAlt = feasible.filter((id) => id !== base);
  const diverse = [];
  const add = (id) => { if (id && !diverse.includes(id) && diverse.length < 3) diverse.push(id); };
  add(v1Alt[0]);
  add(lowAlt[0]);
  // Where possible, spend the remaining slots on action families not
  // represented by the baseline or earlier nominations.
  for (const id of lowAlt) {
    if (![base,...diverse].some((other) => kind(other) === kind(id))) add(id);
  }
  for (const id of v1Alt) add(id);
  return { v1: v1Alt.slice(0,3), feasible: lowAlt.slice(0,3), diverse };
}

export function nominatePosition(position) {
  const v1 = rankV1(position);
  const lower = evaluateFeasibleSchedule({ ...position, adaptiveTurns: 2 });
  return { v1, lower, lists: nominees(v1, lower.actions.map(({ id }) => id)) };
}

export function grade(actions, denominator, baseline, shortlist) {
  assert.equal(new Set(shortlist).size, shortlist.length);
  assert(!shortlist.includes(baseline));
  const abs = (v) => Number(v) / Number(denominator);
  const v1 = actions[baseline];
  assert.equal(typeof v1, 'bigint');
  const top = Object.values(actions).reduce((a,b) => a > b ? a : b);
  const candidates = [baseline, ...shortlist];
  const highest = candidates.map((id) => actions[id]).reduce((a,b) => a > b ? a : b);
  assert(highest >= v1 && highest <= top);
  return { candidates: candidates.length, hitOptimum: highest === top, hasStrictGain: highest > v1,
    regret: abs(top - highest), v1Regret: abs(top - v1) };
}

function addMetric(row, grade) {
  row.roots++;
  if (grade.hitOptimum) row.hits++;
  if (grade.hasStrictGain) row.strictGainFound++;
  row.regretSum += grade.regret;
  row.candidatesSum += grade.candidates;
}
const metrics = () => ({ roots:0, hits:0, strictGainFound:0, regretSum:0, candidatesSum:0 });
export function audit(binary, games, seedBase, stateCap, timeoutMs) {
  assert(Number.isInteger(games) && games >= 1 && games <= 100);
  assert(Number.isInteger(seedBase) && seedBase >= 0 && seedBase + games <= 2 ** 32);
  const rows = [], aggregates = {};
  for (let i=0;i<games;i++) for (const root of probesForSeed(seedBase+i)) {
    if (root.remaining < 8) continue;
    const { position, baseline } = root;
    const row = { seed: root.seed, remaining: root.remaining, position, baseline, baselineKind: kind(baseline) };
    const exact = nativeProbe(binary, position, stateCap, timeoutMs, { maxTurns:10 });
    row.status = exact.status;
    if (exact.status === 'SOLVED_INTEGER') {
      const { v1: byV1, lower: low, lists } = nominatePosition(position);
      assert.equal(byV1[0], baseline);
      assert.equal(baseline, actionId(recommend(position).actions[0]));
      assert.equal(low.denominator, exact.denominator);
      assert(low.actions.every(({ id, lower }) => lower <= exact.actions[id]));
      assert.deepEqual(Object.keys(exact.actions).sort(), byV1.slice().sort());
      row.denominator = exact.denominator.toString();
      row.actionNumerators = Object.fromEntries(Object.entries(exact.actions).map(([id,q]) => [id,q.toString()]));
      row.v1Regret = grade(exact.actions,exact.denominator,baseline,[]).v1Regret;
      row.grades = {};
      for (const [name, ids] of Object.entries(lists)) {
        const first = grade(exact.actions, exact.denominator, baseline, ids.slice(0,1));
        const three = grade(exact.actions, exact.denominator, baseline, ids);
        row.grades[name] = { ids, first, three };
        for (const group of ['all', row.baselineKind, ...(row.v1Regret > 0 ? ['v1Missed'] : [])]) {
          const bucket = aggregates[group] ??= {};
          addMetric(bucket[name+':1'] ??= metrics(), first);
          addMetric(bucket[name+':3'] ??= metrics(), three);
        }
      }
    }
    rows.push(row);
    if (process.env.ORACLE_PROGRESS) console.error('nomination', row.seed, row.remaining, row.status, row.baselineKind);
  }
  return { games, seedBase, stateCap, timeoutMs, aggregates, rows };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [binary, games='8', seed='604000', cap='100000', ms='12000'] = process.argv.slice(2);
  assert(binary);
  console.log(JSON.stringify(audit(binary, Number(games), Number(seed), Number(cap), Number(ms)), null, 2));
}
