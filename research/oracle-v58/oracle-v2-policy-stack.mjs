import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { makeDeepSolver } from './deep-paired-benchmark.mjs';
import { compareTotals } from './midgame-confirm-runtime.mjs';
import { accept } from './midgame-score-confirm.mjs';
import { fairRollStream, play, summarize } from './paired-benchmark.mjs';
import { actionId } from './rollout-screen.mjs';
import { legalScratchIds } from './scratch-audit.mjs';
import { classifyOptions } from './threshold-score-audit.mjs';
import { screen } from './whole-board-score-gate.mjs';
import { selective } from './twelve-turn-straight-scratch.mjs';

const load = name => JSON.parse(readFileSync(name));
const file = name => load(new URL('./' + name + '.json', import.meta.url));
const initial = { seed: 208000000, games: 640, block: 80, paths: 212000000, stride: 2048,
  selectN: 256, tail: 7, cap: 100000, timeoutMs: 12000 };
const replicate = process.env.ORACLE_STACK_REPLICATION === '1' &&
  process.argv[1] === fileURLToPath(import.meta.url);
const design = replicate ? { ...initial, seed: 216000000, games: 960, block: 120,
  paths: 220000000, shortBackend: 'cached-native' } : initial;
const resultFile = replicate ? 'oracle-v2-policy-stack-replication-results' : 'oracle-v2-policy-stack-results';
assert.equal(design.games % design.block, 0);
assert(initial.seed + initial.games <= 216000000 &&
  initial.paths + initial.games * initial.stride <= 220000000);
const prior = file('twelve-turn-straight-whole-games-results').design;
assert(prior.seed + prior.games <= design.seed && design.seed + design.games <= design.paths);
const alt = { type: 'SCORE_NOW', category: 'balut', smallPoints: 0 };
const { guide } = cachedV1Guide(256);
export function guideFor(seed, scratch, midfield, memo, config = design) {
  let checked = false, mid = null, switched = false;
  function choose(position, action) {
    const t = position.turnsRemaining;
    if (t < 12 || t > 16 || position.rollsRemaining !== 0 || action.type !== 'SCORE_NOW') return null;
    const id = actionId(action);
    if (scratch && t === 12 && id === 'score:straight:0' &&
        legalScratchIds(position).includes('score:balut:0') && selective(position)) {
      switched = true;
      return alt;
    }
    if (!midfield || checked) return null;
    const options = classifyOptions(position);
    const a = options.find(o => o.id === id);
    if (!a || options.length < 2) return null;
    checked = true;
    const key = JSON.stringify(position);
    if (!memo.has(key)) {
      const root = { position, a, options };
      const gate = screen(root);
      if (!gate.selected) memo.set(key, null);
      else {
        const b = options.find(o => o.id === gate.id);
        const first = config.paths + (seed - config.seed) * config.stride;
        assert(b);
        const selection = compareTotals({ ...root, b }, first, config.selectN, guide);
        memo.set(key, accept(selection) ? b.action : null);
      }
    }
    const candidate = memo.get(key);
    if (candidate) mid = { turns: t, before: id, after: actionId(candidate) };
    return candidate;
  }
  return { choose, changes: () => ({ mid, scratch: switched }) };
}
const arms = {
  tail: { mid: false, scratch: false },
  mid: { mid: true, scratch: false },
  scratch: { mid: false, scratch: true },
  both: { mid: true, scratch: true },
};
export function game(seed, solver, shortExactSolver) {
  const stream = fairRollStream(seed);
  const v1 = play(stream, 'v1');
  const memo = new Map(), confirmations = new Map();
  const common = p => {
    const key = JSON.stringify([p.scorecard, p.currentDice, p.rollsRemaining]);
    if (!memo.has(key)) {
      const exact = solver(p);
      assert.equal(exact.status, 'EXACT');
      memo.set(key, exact);
    }
    return memo.get(key);
  };
  const names = Object.keys(arms), scores = { v1: v1.totalBig }, changes = {};
  for (const name of names) {
    const { mid, scratch } = arms[name];
    const g = guideFor(seed, scratch, mid, confirmations);
    const r = play(stream, 'exact-tail', v1.trace, design.tail, common, undefined,
      (mid || scratch) ? g.choose : undefined, { jointMidScratch: scratch, shortExactSolver });
    assert.deepEqual(r.trace.slice(0,12), v1.trace.slice(0,12));
    scores[name] = r.totalBig;
    changes[name] = g.changes();
    if (changes[name].scratch) assert.equal(r.trace[16].at(-1).id, 'score:balut:0');
    if (changes[name].mid) {
      const m = changes[name].mid;
      assert.equal(r.trace[28-m.turns].at(-1).id, m.after);
    }
  }
  return { seed, scores, changes, exactSolves: memo.size };
}
function report(rows) {
  assert.equal(rows.length, design.games);
  let exactSolves = 0, shortSolves = 0;
  const n = { mid: 0, scratch: 0, scratchAfterMid: 0, overlaps: 0 };
  for (const [i, r] of rows.entries()) {
    assert.equal(r.seed, design.seed+i); assert(r.exactSolves > 0);
    exactSolves += r.exactSolves;
    if (replicate) {
      assert(Number.isInteger(r.shortSolves) && r.shortSolves >= 4);
      shortSolves += r.shortSolves;
    }
    const { scores: s, changes: c } = r;
    assert(Object.values(s).every(Number.isInteger));
    assert.deepEqual(c.tail, { mid: null, scratch: false });
    assert.equal(c.mid.scratch, false); assert.equal(c.scratch.mid, null);
    assert.deepEqual(c.both.mid, c.mid.mid); // scratch activates last in its window.
    if (!c.mid.mid) { assert.equal(s.mid,s.tail); assert.equal(s.both,s.scratch); }
    if (!c.scratch.scratch) assert.equal(s.scratch,s.tail);
    if (!c.both.scratch) assert.equal(s.both,s.mid);
    n.mid += Number(Boolean(c.mid.mid));
    n.scratch += Number(c.scratch.scratch);
    n.scratchAfterMid += Number(c.both.scratch);
    n.overlaps += Number(Boolean(c.both.mid && c.both.scratch));
  }
  const stat = f => {
    const d = rows.map(r => f(r.scores));
    return { ...summarize(d), signs: [1,0,-1].map(s=>d.filter(x=>Math.sign(x)===s).length) };
  };
  return { n, exactSolves, ...(replicate ? { shortSolves } : {}), stackVsV1: stat(s=>s.both-s.v1), tailVsV1: stat(s=>s.tail-s.v1),
    middleVsTail: stat(s=>s.mid-s.tail), scratchVsTail: stat(s=>s.scratch-s.tail),
    stackVsTail: stat(s=>s.both-s.tail), scratchAfterMiddle: stat(s=>s.both-s.mid),
    interaction: stat(s=>s.both+s.tail-s.mid-s.scratch) };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [mode, ...rest] = process.argv.slice(2);
  if (mode === '--offsets') console.log(Array.from({ length: design.games / design.block }, (_, i) => i*design.block).join(' '));
  else if (mode === '--merge') {
    const rows = rest.flatMap(load);
    console.log('{"design":' + JSON.stringify(design) + ',"rows":[\n' + rows.map(row=>JSON.stringify(row)).join(',\n') +
      '\n],"summary":' + JSON.stringify(report(rows),null,2) + '}');
  } else if (mode === '--frozen') {
    const r = file(resultFile);
    assert.deepEqual(r.design, design); assert.deepEqual(r.summary, report(r.rows));
    console.log('PASS: independent paired games, policy identities and exact-tail attribution');
  } else {
    const solver = makeDeepSolver(mode, design.cap, design.timeoutMs);
    const rows = Array.from({ length: design.block }, (_, i) => {
      const seed = design.seed + Number(rest[0]) + i;
      if (!replicate) return game(seed, solver);
      const short = new Map();
      const nativeShort = p => {
        assert(p.turnsRemaining >= 1 && p.turnsRemaining <= 4);
        const key = JSON.stringify([p.scorecard, p.currentDice, p.rollsRemaining]);
        if (!short.has(key)) {
          const value = solver(p);
          assert.equal(value.status, 'EXACT');
          short.set(key, value);
        }
        return short.get(key);
      };
      return { ...game(seed, solver, nativeShort), shortSolves: short.size };
    });
    console.log(JSON.stringify(rows));
  }
}
