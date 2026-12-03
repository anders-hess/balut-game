import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream, play, summarize } from './paired-benchmark.mjs';
import { actionId, rolloutScreen, suffixScore } from './rollout-screen.mjs';

export const CHECKPOINTS = { early: [24, 20], middle: [16, 12] };
const empty = () => Object.fromEntries(CATEGORIES.map((cat) => [cat, Array(4).fill(null)]));

export function baselineOnStream(stream, guide = fastV1Guide) {
  const opening = { scorecard: empty(), currentDice: stream[0][0], rollsRemaining: 2, turnsRemaining: 28 };
  const checkpoints = { early: [], middle: [] };
  const ids = [];
  const score = suffixScore(opening, guide(opening), stream, guide, (position, action) => {
    ids.push(actionId(action));
    if (position.rollsRemaining !== 2) return;
    for (const [phase, turns] of Object.entries(CHECKPOINTS)) {
      if (turns.includes(position.turnsRemaining)) checkpoints[phase].push({ position, action });
    }
  });
  assert(Object.values(checkpoints).every((list) => list.length === 2));
  return { score, checkpoints, ids };
}

// This is exactly one screened disagreement per game and phase, even when
// rejected. The second checkpoint can be reached only if the first had no
// challenger. Simulation draws are independent of the realized game stream.
export function screenOne(checkpoints, stream, v1Score, trials, seed, screen = rolloutScreen) {
  let checked = 0;
  let totalMs = 0;
  for (const { position, action } of checkpoints) {
    const sampleSeed = seed + checked * 512;
    checked++;
    const out = screen(position, trials, sampleSeed, fastV1Guide);
    totalMs += out.ms;
    assert.equal(out.baseline.id, actionId(action));
    if (out.status === 'NO_CHALLENGER') {
      assert(!out.challenger);
      continue;
    }
    assert(['KEEP_V1', 'ESTIMATED_OVERRIDE'].includes(out.status));
    const accepted = out.status === 'ESTIMATED_OVERRIDE';
    assert.equal(out.chosen.id, accepted ? out.challenger.id : out.baseline.id);
    let realized = v1Score;
    if (accepted) {
      // The reference continuation still uses the deployed V1 source for
      // both realized scores; the fast guide only makes screening feasible.
      const keep = suffixScore(position, action, stream);
      assert.equal(keep, v1Score);
      realized = suffixScore(position, out.chosen, stream);
    }
    const { pairs, ...calibration } = out.paired;
    assert.equal(pairs.length, trials);
    return { checked, status: out.status, tried: true, realized, ms: totalMs,
      turnsRemaining: position.turnsRemaining, dice: position.currentDice,
      baseline: out.baseline.id, challenger: out.challenger.id, calibration };
  }
  return { checked, status: 'NO_CHALLENGER', tried: false, realized: v1Score, ms: totalMs };
}

function summarizePhase(items, pairs, phase) {
  const d = pairs.map((p) => p[phase] - p.v1);
  const routes = { score: 0, scratch: 0, reroll: 0 };
  for (const r of items) if (r.tried) {
    const kind = r.baseline.startsWith('hold:') ? 'reroll' : r.baseline.endsWith(':0') ? 'scratch' : 'score';
    routes[kind]++;
  }
  const elapsed = items.map((x) => x.ms).sort((a, b) => a - b);
  return { ...summarize(d), wins: d.filter((n) => n > 0).length,
    ties: d.filter((n) => n === 0).length, losses: d.filter((n) => n < 0).length,
    checked: items.reduce((a, x) => a + x.checked, 0), screened: items.filter((x) => x.tried).length,
    overrides: items.filter((x) => x.status === 'ESTIMATED_OVERRIDE').length, routes,
    screenP95Ms: elapsed[Math.ceil(elapsed.length * 0.95) - 1], screenMaxMs: elapsed.at(-1) };
}

export function pairedOneShot(games, seedBase, trials) {
  assert(Number.isInteger(games) && games >= 1 && games <= 512);
  assert(Number.isInteger(seedBase) && seedBase >= 0 && seedBase + games <= 2 ** 32);
  assert(Number.isInteger(trials) && trials >= 2 && trials <= 512);
  const phases = Object.keys(CHECKPOINTS);
  const rows = { early: [], middle: [] };
  const pairs = [];
  let checkedReferenceDecisions = 0;
  for (let i = 0; i < games; i++) {
    const seed = seedBase + i;
    const stream = fairRollStream(seed);
    const v1 = baselineOnStream(stream);
    // Compare several complete traces against actual deployed V1 before
    // using the accelerated guide for the remaining baseline trajectories.
    if (i < 3) {
      const actual = play(stream, 'v1');
      assert.equal(v1.score, actual.totalBig);
      assert.deepEqual(v1.ids, actual.trace.flat().map(({ id }) => id));
      checkedReferenceDecisions += v1.ids.length;
    }
    const p = { seed, v1: v1.score };
    for (const [j, phase] of phases.entries()) {
      // Disjoint deterministic simulations between games and phases, never
      // touching the seed range used for the realized paired games.
      const sampleSeed = 900000000 + (seedBase % 1000) * 1048576 + i * 2048 + j * 1024;
      assert(sampleSeed > seedBase + games || sampleSeed + 1024 <= seedBase);
      const r = screenOne(v1.checkpoints[phase], stream, v1.score, trials, sampleSeed);
      rows[phase].push({ seed, ...r });
      p[phase] = r.realized;
    }
    pairs.push(p);
    if (process.env.ORACLE_PROGRESS) console.error('paired game', i + 1, 'of', games, p);
  }
  return { games, seedBase, trials, checkedReferenceDecisions, checkpoints: CHECKPOINTS,
    summary: Object.fromEntries(phases.map((p) => [p, summarizePhase(rows[p], pairs, p)])), pairs, rows };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [games = '16', seed = '589500', trials = '64'] = process.argv.slice(2);
  console.log(JSON.stringify(pairedOneShot(Number(games), Number(seed), Number(trials)), null, 2));
}
