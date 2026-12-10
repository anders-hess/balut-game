import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { actionId, suffixScore } from './rollout-screen.mjs';
import { legalScratchIds, scratch } from './scratch-audit.mjs';

const archived = () => JSON.parse(readFileSync(new URL('./scratch-audit-results.json', import.meta.url))).rows
  .filter(row => Number(row.group) >= 8).map(({ seed, position, baseline, exact }) =>
    ({ source: 'archive', seed, position, baseline, priorSolved: !!exact, priorBestScratchIsGlobal: exact?.bestScratchIsGlobal }));

export function contrast(actions, baseline, nominations) {
  const values = Object.entries(actions);
  assert(values.length > 1 && values.every(([id, q]) => /^score:[^:]+:\d+$/.test(id) && typeof q === 'bigint'));
  const zeros = values.filter(([id]) => id.endsWith(':0'));
  const positive = values.filter(([id]) => !id.endsWith(':0'));
  assert(zeros.length && positive.length && baseline in actions);
  assert(zeros.some(([id]) => id === nominations.scratch) && positive.some(([id]) => id === nominations.positive));
  const top = entries => entries.reduce((a, [, q]) => a > q ? a : q, entries[0][1]);
  const z = top(zeros), p = top(positive), best = z > p ? z : p;
  const bestFamily = p > z ? 'positive' : p < z ? 'scratch' : 'tie';
  const baseFamily = baseline.endsWith(':0') ? 'scratch' : 'positive';
  const challenger = nominations[baseFamily === 'scratch' ? 'positive' : 'scratch'];
  return {
    bestFamily, baseFamily, challenger, scratchTop: zeros.filter(([, q]) => q === z).map(([id]) => id).sort(),
    positiveTop: positive.filter(([, q]) => q === p).map(([id]) => id).sort(),
    familyMargin: p - z, v1Regret: best - actions[baseline],
    challengerDelta: actions[challenger] - actions[baseline],
    challengerRegret: best - actions[challenger],
  };
}

function sampleFresh(count = 4) {
  const groups = new Map([8, 9, 10].flatMap(n => ['scratch', 'positive'].map(f => [n + ':' + f, []])));
  for (let seed = 630000; seed < 630500 && [...groups.values()].some(xs => xs.length < count); seed++) {
    const stream = fairRollStream(seed);
    const opening = { turnsRemaining: 28, rollsRemaining: 2, currentDice: stream[0][0],
      scorecard: Object.fromEntries(CATEGORIES.map(c => [c, Array(4).fill(null)])) };
    suffixScore(opening, fastV1Guide(opening), stream, fastV1Guide, (position, action) => {
      if (position.rollsRemaining !== 0 || !action || action.type !== 'SCORE_NOW') return;
      const group = groups.get(position.turnsRemaining + ':' + (scratch(action) ? 'scratch' : 'positive'));
      if (!group || group.length >= count) return;
      const zeros = legalScratchIds(position).length;
      const available = CATEGORIES.filter(c => position.scorecard[c].includes(null)).length;
      if (zeros > 0 && zeros < available) group.push({ source: 'fresh', seed, position, baseline: actionId(action) });
    });
  }
  assert([...groups.values()].every(xs => xs.length === count));
  return [...groups.values()].flat();
}

function study(binary) {
  return [...archived(), ...sampleFresh()].map(row => {
    const { baseline, position } = row;
    assert.equal(baseline, actionId(recommend(position).actions[0]));
    assert.equal(position.rollsRemaining, 0);
    const ranking = evaluateFeasibleSchedule({ ...position, adaptiveTurns: 2 });
    const z = ranking.actions.find(scratch), p = ranking.actions.find(a => !scratch(a));
    const { priorSolved, priorBestScratchIsGlobal } = row;
    if (!z || !p) {
      assert(!z || row.source === 'archive');
      assert(!priorSolved || priorBestScratchIsGlobal);
      return { ...row, status: 'NO_MIXED_ACTIONS' };
    }
    const nominations = { scratch: z.id, positive: p.id };
    const screen = p.lower > z.lower ? 'positive' : p.lower < z.lower ? 'scratch' : 'tie';
    const out = nativeProbe(binary, position, 100000, 12000, { maxTurns: 10 });
    if (process.env.ORACLE_PROGRESS) console.error(row.source, position.turnsRemaining, row.seed, out.status);
    if (!out.actions) {
      assert(!priorSolved, 'archived exact root did not reproduce');
      return { ...row, nominations, screen, status: out.status };
    }
    assert.equal(out.denominator, ranking.denominator);
    assert(ranking.actions.every(a => a.lower <= out.actions[a.id]));
    const exact = contrast(out.actions, baseline, nominations);
    if (priorSolved) assert.equal(exact.bestFamily !== 'positive', priorBestScratchIsGlobal);
    const { familyMargin, v1Regret, challengerDelta, challengerRegret, ...labels } = exact;
    const bp = n => Number(n) / Number(out.denominator);
    return { ...row, nominations, screen, status: out.status, states: out.states, exact: {
      ...labels, familyMarginBP: bp(familyMargin), v1RegretBP: bp(v1Regret),
      challengerDeltaBP: bp(challengerDelta), challengerRegretBP: bp(challengerRegret),
    } };
  });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  assert(process.argv[2]);
  const start = performance.now(), rows = study(process.argv[2]);
  console.log(JSON.stringify({ rows, elapsedMs: Math.round(performance.now()-start) }, null, 2));
}
