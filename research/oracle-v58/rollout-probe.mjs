import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { fairRollStream, play } from './paired-benchmark.mjs';
import { applyScore, rolloutScreen } from './rollout-screen.mjs';
import { fastV1Guide } from './fast-v1-guide.mjs';

function checkpoints(trace, targets) {
  let scorecard = Object.fromEntries(CATEGORIES.map((cat) => [cat, Array(4).fill(null)]));
  const out = [];
  for (let t = 0; t < 28; t++) {
    const turnsRemaining = 28 - t;
    const turn = trace[t];
    if (targets.includes(turnsRemaining)) {
      for (let k = 0; k < turn.length; k++) {
        const { dice, id } = turn[k];
        out.push({ position: { scorecard, currentDice: dice, rollsRemaining: 2 - k, turnsRemaining }, v1: id });
      }
    }
    const last = turn.at(-1);
    scorecard = applyScore(scorecard, last.dice, last.action);
  }
  return out;
}

function tryRoots(roots, predicate, n, native, sims, seedBase, guide) {
  const selected = [];
  const coverage = { scanned: 0, eligible: 0 };
  for (const root of roots.filter(({ position }) => predicate(position))) {
    coverage.scanned++;
    const out = evaluateFeasibleSchedule({ ...root.position, adaptiveTurns: 2 });
    const base = out.actions.find(({ id }) => id === root.v1);
    assert(base);
    if (base.lower === out.actions[0].lower) continue;
    coverage.eligible++;
    if (selected.length >= n) continue;
    const rollsSeed = seedBase + selected.length * 2048;
    const screen = rolloutScreen(root.position, sims, rollsSeed, guide);
    assert.equal(screen.baseline.id, root.v1);
    assert(screen.challenger);
    const { position: { currentDice, rollsRemaining, turnsRemaining }, gameSeed } = root;
    const row = { gameSeed, currentDice, rollsRemaining, turnsRemaining,
      status: screen.status, v1: screen.baseline.id, challenger: screen.challenger.id,
      chosen: screen.chosen.id, rollout: screen.paired, ms: screen.ms };
    if (turnsRemaining <= 7) {
      const exact = nativeProbe(native, root.position, 200000, 25000);
      assert.equal(exact.status, 'SOLVED_INTEGER');
      const optimal = Object.values(exact.actions).reduce((a, b) => a > b ? a : b);
      const bp = (x) => Number(x) / Number(exact.denominator);
      row.exact = { trueChallengerGain: bp(exact.actions[row.challenger] - exact.actions[row.v1]),
        chosenRegret: bp(optimal - exact.actions[row.chosen]), v1Regret: bp(optimal - exact.actions[row.v1]) };
    }
    selected.push(row);
    if (process.env.ORACLE_PROGRESS) console.error('probed', turnsRemaining, 'seed', gameSeed, screen.status);
  }
  return { ...coverage, selected };
}

export function experiment(native, games = 6, seedBase = 588000, exactSims = 32, otherSims = 8, useFast = false, offset = 0) {
  assert(native && Number.isInteger(games) && games >= 1 && games <= 100);
  assert(Number.isInteger(offset) && offset >= 0 && offset <= 1000000000);
  const guide = useFast ? fastV1Guide : undefined;
  const roots = [];
  for (let i = 0; i < games; i++) {
    const gameSeed = seedBase + i;
    const trace = play(fairRollStream(gameSeed), 'v1').trace;
    roots.push(...checkpoints(trace, [24, 20, 16, 12, 7, 6, 5]).map((root) => ({ ...root, gameSeed })));
  }
  return { games, seedBase, exactSims, otherSims, guide: useFast ? 'fast-v1' : 'reference-v1', offset, probes: {
    exactOverlap: tryRoots(roots, (p) => p.turnsRemaining <= 7, 8, native, exactSims, 10588000 + offset, guide),
    middle: tryRoots(roots, (p) => p.turnsRemaining >= 11 && p.turnsRemaining <= 19, 2, native, otherSims, 20588000 + offset, guide),
    early: tryRoots(roots, (p) => p.turnsRemaining >= 20, 2, native, otherSims, 30588000 + offset, guide),
  } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [native, games = '6', seed = '588000', exactSims = '32', otherSims = '8', guide = 'reference', offset = '0'] = process.argv.slice(2);
  assert(['reference', 'fast'].includes(guide));
  console.log(JSON.stringify(experiment(native, Number(games), Number(seed), Number(exactSims), Number(otherSims),
    guide === 'fast', Number(offset)),
    null, 2));
}
