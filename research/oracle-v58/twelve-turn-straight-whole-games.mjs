import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { makeDeepSolver } from './deep-paired-benchmark.mjs';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream, play, summarize } from './paired-benchmark.mjs';
import { actionId, suffixScore } from './rollout-screen.mjs';
import { legalScratchIds } from './scratch-audit.mjs';
import { selective } from './twelve-turn-straight-scratch.mjs';

const load = name => JSON.parse(readFileSync(name));
const file = name => load(new URL('./' + name + '.json', import.meta.url));
const design = { seed: 204000000, games: 4800, tail: 7, cap: 100000, timeoutMs: 12000 };
const prior = file('twelve-turn-straight-transfer-results').design;
assert(prior.continuationSeed + prior.games * prior.stride <= design.seed);
const v1Id = 'score:straight:0', altId = 'score:balut:0';
const alt = { type: 'SCORE_NOW', category: 'balut', smallPoints: 0 };
function pick(position, v1) {
  return actionId(v1) === v1Id && position.turnsRemaining === 12 && position.rollsRemaining === 0 &&
    legalScratchIds(position).includes(altId) && selective(position) ? alt : null;
}
function collect() {
  const switches = [];
  for (let seed = design.seed; seed < design.seed + design.games; seed++) {
    const stream = fairRollStream(seed);
    const opening = { turnsRemaining: 28, rollsRemaining: 2, currentDice: stream[0][0],
      scorecard: Object.fromEntries(CATEGORIES.map(c => [c, Array(4).fill(null)])) };
    suffixScore(opening, fastV1Guide(opening), stream, fastV1Guide, (p, a) => {
      if (pick(p, a)) switches.push(seed);
    });
  }
  assert(switches.length && new Set(switches).size === switches.length);
  return switches;
}
const switches = process.env.ORACLE_STRAIGHT_WHOLE_MANIFEST ? load(process.env.ORACLE_STRAIGHT_WHOLE_MANIFEST) : collect();
function game(seed, solver) {
  const stream = fairRollStream(seed);
  const pure = play(stream, 'v1').trace;
  const memo = new Map();
  const common = p => {
    const key = JSON.stringify([p.scorecard, p.currentDice, p.rollsRemaining]);
    if (!memo.has(key)) {
      const result = solver(p);
      assert.equal(result.status, 'EXACT');
      memo.set(key, result);
    }
    return memo.get(key);
  };
  const a = play(stream, 'exact-tail', pure, design.tail, common);
  let picked = 0;
  const choose = (p, candidate) => {
    const x = pick(p, candidate);
    if (x) picked++;
    return x;
  };
  const b = play(stream, 'exact-tail', pure, design.tail, common, undefined, choose, { straightScratch: true });
  assert.equal(picked, 1);
  // Identical roll paths before the intervention; verify the exact changed move.
  assert.deepEqual(a.trace.slice(0, 16), b.trace.slice(0, 16));
  const ai = a.trace[16], bi = b.trace[16];
  assert.deepEqual(ai.slice(0, 2), bi.slice(0, 2));
  assert.deepEqual(ai[2].dice, bi[2].dice);
  assert.equal(ai[2].id,v1Id); assert.equal(bi[2].id,altId);
  return { seed, control: a.totalBig, switch: b.totalBig, calls: memo.size };
}
function report(rows) {
  assert.deepEqual(rows.map(r => r.seed), switches);
  const delta = new Map(rows.map(r => {
    assert(Number.isInteger(r.control) && Number.isInteger(r.switch) && r.calls > 0);
    return [r.seed, r.switch-r.control];
  }));
  const affected = [...delta.values()];
  const all = Array.from({ length: design.games }, (_, i) => delta.get(design.seed+i) ?? 0);
  return { switched: rows.length, solvedValues: rows.reduce((s,r)=>s+r.calls,0),
    affectedSigns: [1,0,-1].map(s=>affected.filter(x=>Math.sign(x)===s).length),
    allSigns: [1,0,-1].map(s=>all.filter(x=>Math.sign(x)===s).length),
    conditionalOnSwitch: summarize(affected), perGame: summarize(all) };
}
const [mode, ...rest] = process.argv.slice(2);
if (mode === '--manifest') console.log(JSON.stringify(switches));
else if (mode === '--offsets') console.log(Array.from({length: 8}, (_,j) => j).join(' '));
else if (mode === '--merge') {
  const rows = rest.flatMap(load);
  console.log(JSON.stringify({ design, rows, summary: report(rows) }, null, 2));
} else if (mode === '--frozen') {
  const r = file('twelve-turn-straight-whole-games-results');
  assert.deepEqual(r.design, design); assert.deepEqual(r.summary, report(r.rows));
  console.log('PASS: identical physical dice, isolated scratch switch, game-level comparison and exact tail');
} else {
  const solver = makeDeepSolver(mode, design.cap, design.timeoutMs);
  const block = Math.ceil(switches.length / 8), offset = Number(rest[0])*block;
  console.log(JSON.stringify(switches.slice(offset, offset+block).map(seed => game(seed,solver))));
}
