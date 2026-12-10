import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeDeepSolver } from './deep-paired-benchmark.mjs';
import { guideFor } from './oracle-v2-policy-stack.mjs';
import { opening, findAction } from './opening-whole-games.mjs';
import { openingRerollDesign } from './opening-whole-turn.mjs';
import { fairRollStream, play, summarize } from './paired-benchmark.mjs';

const load = name => JSON.parse(readFileSync(name));
const file = name => load(new URL('./' + name + '.json', import.meta.url));
const prior = file('oracle-v2-policy-stack-replication-results').design;
const { plan } = file('opening-whole-turn-results');
const { mass, plans } = openingRerollDesign(plan.sum);
assert.deepEqual(mass, file('opening-hold-replication-results').mass);
assert.deepEqual(plans.baseline, plan.baselinePlan);
for (const [layer, actions] of plans.baseline.entries()) {
  for (const [i, id] of actions.entries()) {
    if (id.startsWith('score:')) assert.equal(plans.hold[layer][i], id);
    else assert.match(plans.hold[layer][i], /^hold:/);
  }
}

const design = { ...prior, seed: 224000000, games: 640, block: 80, paths: 228000000 };
assert(prior.seed + prior.games < design.seed && prior.paths + prior.games * prior.stride < design.paths);
assert.equal(design.games % design.block, 0);
const names = ['tail', 'mid', 'hold', 'holdMid'];
const key = p => JSON.stringify([p.scorecard, p.currentDice, p.rollsRemaining]);

function game(seed, solve) {
  const stream = fairRollStream(seed);
  const control = opening(plans.baseline, stream), hold = opening(plans.hold, stream);
  const base = play(stream, 'v1');
  assert.deepEqual(base.trace[0].map(x => x.id), control.actions);
  const deep = new Map(), short = new Map(), confirms = new Map();
  function exact(memo, p) {
    const k = key(p);
    if (!memo.has(k)) {
      const result = solve(p);
      assert.equal(result.status, 'EXACT');
      memo.set(k, result);
    }
    return memo.get(k);
  }
  const scores = { v1: base.totalBig }, changes = {};
  const sameBoard = control.id === hold.id; // Only the recorded score affects turn 2.
  function arm(exp, openingChoice, middle) {
    const g = guideFor(seed, false, middle, confirms, design);
    const r = play(stream, 'exact-tail', base.trace, design.tail,
      p => exact(deep,p), undefined, middle ? g.choose : undefined, {
        openingChoice, shortExactSolver: p => exact(short,p),
      });
    assert.deepEqual(r.trace[0].map(x=>x.id), exp.actions);
    const m = g.changes().mid;
    if (m) assert.equal(r.trace[28-m.turns].at(-1).id,m.after);
    return [r.totalBig, m];
  }
  const select = p => findAction(plans.hold, p);
  [scores.tail, changes.tail] = arm(control, undefined, false);
  [scores.mid, changes.mid] = arm(control, undefined, true);
  [scores.hold, changes.hold] = sameBoard ? [scores.tail,changes.tail] : arm(hold, select, false);
  [scores.holdMid, changes.holdMid] = sameBoard ? [scores.mid,changes.mid] : arm(hold, select, true);
  return { seed, control:control.actions, hold:hold.actions, scores, changes, deep:deep.size, short:short.size };
}
function report(rows) {
  assert.equal(rows.length, design.games);
  const n = { openingActions:0, openingScores:0, midWithoutHold:0, midWithHold:0,
    midOverrideChangedByHold:0, deep:0,short:0 };
  for (const [i,r] of rows.entries()) {
    assert.equal(r.seed, design.seed+i);
    assert([r.scores.v1,...names.map(k=>r.scores[k])].every(Number.isInteger));
    assert(r.deep > 0 && r.short >= 4);
    assert.equal(r.changes.hold,null); assert.equal(r.changes.tail,null);
    const first = r.control.findIndex((a,k)=>a!==r.hold[k]);
    if(first>=0) {
      // The first deliberate divergence was a dice selection, not stop timing.
      assert.match(r.control[first],/^hold:/); assert.match(r.hold[first],/^hold:/);
      ++n.openingActions;
    } else assert.deepEqual(r.control,r.hold);
    if(r.control.at(-1)!==r.hold.at(-1)) ++n.openingScores;
    else {
      assert.equal(r.scores.tail,r.scores.hold); assert.equal(r.scores.mid,r.scores.holdMid);
      assert.deepEqual(r.changes.mid,r.changes.holdMid);
    }
    if(r.changes.mid) ++n.midWithoutHold; else assert.equal(r.scores.mid,r.scores.tail);
    if(r.changes.holdMid) ++n.midWithHold; else assert.equal(r.scores.holdMid,r.scores.hold);
    if(JSON.stringify(r.changes.mid)!==JSON.stringify(r.changes.holdMid)) ++n.midOverrideChangedByHold;
    n.deep += r.deep; n.short += r.short;
  }
  const stat = f => {
    const d = rows.map(r=>f(r.scores));
    return { ...summarize(d), signs:[1,0,-1].map(s=>d.filter(x=>Math.sign(x)===s).length) };
  };
  return { n, fullVsV1:stat(s=>s.holdMid-s.v1), tailVsV1:stat(s=>s.tail-s.v1),
    holdGivenMid:stat(s=>s.holdMid-s.mid), holdGivenTail:stat(s=>s.hold-s.tail),
    midWithoutHold:stat(s=>s.mid-s.tail), midWithHold:stat(s=>s.holdMid-s.hold),
    interaction:stat(s=>s.holdMid-s.hold-s.mid+s.tail) };
}

const [mode, ...rest] = process.argv.slice(2);
if (mode === '--offsets') console.log(Array.from({ length: design.games / design.block }, (_, i) => i*design.block).join(' '));
else if (mode === '--merge') {
  const rows = rest.flatMap(load);
  console.log('{"design":' + JSON.stringify(design) + ',"rows":[\n' + rows.map(row=>JSON.stringify(row)).join(',\n') +
    '\n],"summary":' + JSON.stringify(report(rows),null,2) + '}');
} else if (mode === '--frozen') {
  const r = file('opening-hold-policy-stack-results');
  assert.deepEqual(r.design, design); assert.deepEqual(r.summary, report(r.rows));
  console.log('PASS: hold-only opening × midgame scoring ablation with exact ending');
} else {
  assert(mode && rest.length === 1);
  const solver = makeDeepSolver(mode, design.cap, design.timeoutMs);
  console.log(JSON.stringify(Array.from({ length: design.block }, (_, j) =>
    game(design.seed + Number(rest[0]) + j, solver))));
}
