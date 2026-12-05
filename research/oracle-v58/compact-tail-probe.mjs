import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { makeDeepSolver } from './deep-paired-benchmark.mjs';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { actionId, suffixScore } from './rollout-screen.mjs';

const fixture = JSON.parse(readFileSync(new URL('./extended-paired-results.json', import.meta.url)));
const rootOf = (stream) => ({
  scorecard: Object.fromEntries(CATEGORIES.map((cat) => [cat, Array(4).fill(null)])),
  currentDice: stream[0][0], rollsRemaining: 2, turnsRemaining: 28,
});

function preferExact(v1, run) {
  assert.equal(run.status, 'EXACT');
  const best = run.actions.reduce((a, b) => a.lower >= b.lower ? a : b);
  const old = run.actions.find((a) => a.id === actionId(v1));
  assert(old);
  return best.lower > old.lower ? best : v1;
}

export function compactProbe(oldSolve, nextSolve) {
  const started = performance.now();
  const rows = [];
  for (const pair of fixture.pairs) {
    const stream = fairRollStream(pair.seed);
    const opening = rootOf(stream);
    const v1Ids = {};
    suffixScore(opening, fastV1Guide(opening), stream, fastV1Guide, (p, a) => {
      if (p.rollsRemaining === 2) v1Ids[p.turnsRemaining] = actionId(a);
    });
    const diverged = [];
    suffixScore(opening, fastV1Guide(opening), stream, (position) => {
      const n = position.turnsRemaining;
      if (position.rollsRemaining !== 2 || n < 8 || n > 10) return fastV1Guide(position);

      const v1 = recommend(position).actions[0];
      const prior = pair.extraRoutes[n];
      // Reconstruct the frozen policy, not the new one. On capped roots
      // the frozen policy is V1, even if the new build can solve it.
      const old = prior === 'EXACT' ? oldSolve(position) : { status: prior };
      assert.equal(old.status, prior, 'frozen solved root must replay');
      const next = nextSolve(position);
      const short = ({ actions, denominator, ...rest }) => rest;
      const row = { seed: pair.seed, remaining: n, position, old: short(old), compact: short(next) };
      if (old.status === 'EXACT') {
        assert.equal(next.status, 'EXACT');
        assert.equal(next.denominator, old.denominator);
        assert.deepEqual(next.actions, old.actions);
        assert(next.states <= old.states);
        row.exactParityActions = old.actions.length;
      } else if (next.status === 'EXACT') {
        row.newlySolved = true;
        row.strictImprovementVsV1 = actionId(preferExact(v1, next)) !== actionId(v1);
      }
      rows.push(row);
      const frozenAction = old.status === 'EXACT' ? preferExact(v1, old) : v1;
      if (actionId(frozenAction) !== v1Ids[n]) diverged.push(n);
      if (process.env.ORACLE_PROGRESS) console.error(pair.seed, n, old.status, next.status, old.states, next.states);
      return frozenAction;
    });
    assert.deepEqual(diverged, pair.divergencesFromV1Trace);
  }

  const summary = Object.fromEntries([8, 9, 10].map((n) => {
    const g = rows.filter((x) => x.remaining === n);
    const paired = g.filter((x) => x.exactParityActions);
    return [n, { positions: g.length, previouslySolved: paired.length,
      compactSolved: g.filter((x) => x.compact.status === 'EXACT').length,
      exactParityActions: paired.reduce((s, x) => s + x.exactParityActions, 0),
      oldStatesOnPairs: paired.reduce((s, x) => s + x.old.states, 0),
      compactStatesOnPairs: paired.reduce((s, x) => s + x.compact.states, 0),
      compactStateLimit: g.filter((x) => x.compact.status === 'STATE_LIMIT').length,
      compactTimeout: g.filter((x) => x.compact.status === 'TIMEOUT').length }];
  }));
  return { stateCap: fixture.stateCap, timeoutMs: fixture.timeoutMs, seedBase: fixture.seedBase,
    summary, elapsedMs: Math.round(performance.now() - started), rows };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [old, compact] = process.argv.slice(2);
  assert(old && compact);
  const solver = (bin) => makeDeepSolver(bin, fixture.stateCap, fixture.timeoutMs, { maxTurns: 10 });
  console.log(JSON.stringify(compactProbe(solver(old), solver(compact)), null, 2));
}
