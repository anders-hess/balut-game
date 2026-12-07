import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { applyReroll, fairRollStream, summarize } from './paired-benchmark.mjs';
import { actionId, applyScore, suffixScore } from './rollout-screen.mjs';

const load = name => JSON.parse(readFileSync(name));
const file = name => load(new URL('./' + name + '.json', import.meta.url));
const design = { seed:264000000, games:6144, continuationSeed:268000000,
  samples:48, stride:128, tail:7, cap:100000, timeoutMs:12000, horizons:[12,13,14], dice:[4,4,5,6,6] };
const prior = file('choice25-stop-audit-results').design;
assert(prior.seed+prior.turns.length*prior.stride<=design.seed && design.seed+design.games<=design.continuationSeed);
const contender = { type:'SCORE_NOW',category:'choice',smallPoints:25 };
const den = 7776n ** BigInt(design.tail * 3);
const { guide } = cachedV1Guide();
function collect() {
  const roots=[];
  const triggers={12:0,13:0,14:0},firstByTurn={12:0,13:0,14:0};
  let repeated=0;
  for(let seed=design.seed;seed<design.seed+design.games;seed++){
    const stream=fairRollStream(seed);
    const opening={turnsRemaining:28,rollsRemaining:2,currentDice:stream[0][0],
      scorecard:Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]))};
    let hit=false;
    suffixScore(opening,guide(opening),stream,guide,(position,baseline)=>{
      const t=position.turnsRemaining;
      if(!design.horizons.includes(t)||position.rollsRemaining!==1||
          !position.scorecard.choice.includes(null)||baseline.type!=='REROLL'||
          position.currentDice.slice().sort().join('')!==design.dice.join(''))return;
      ++triggers[t];
      if(hit){++repeated;return;}
      hit=true; ++firstByTurn[t];
      roots.push({seed,position,baseline});
    });
  }
  return { roots, counts:{triggers,firstByTurn,repeated,switched:roots.length} };
}
const { roots, counts } = process.env.ORACLE_CHOICE25_TRANSFER_MANIFEST ?
  load(process.env.ORACLE_CHOICE25_TRANSFER_MANIFEST) : collect();
assert(roots.length > 0);
function toTail(position, first, stream) {
  let card;
  if(first.type==='REROLL'){
    assert.equal(position.rollsRemaining,1);
    const dice=applyReroll(position.currentDice,first.held,stream[28-position.turnsRemaining][2]);
    const stop=guide({...position,currentDice:dice,rollsRemaining:0});
    assert.equal(stop.type,'SCORE_NOW');
    card=applyScore(position.scorecard,dice,stop);
  } else card=applyScore(position.scorecard,position.currentDice,first);
  for (let t = 28 - (position.turnsRemaining - 1); t < 28 - design.tail; t++) {
    let dice = stream[t][0];
    for (let r = 2; r >= 0; r--) {
      const action = guide({ scorecard: card, currentDice: dice, rollsRemaining: r, turnsRemaining: 28 - t });
      if (action.type === 'SCORE_NOW') {
        card = applyScore(card, dice, action);
        break;
      }
      assert(r > 0);
      dice = applyReroll(dice, action.held, stream[t][3-r]);
    }
  }
  return card;
}
function evaluate(binary, root) {
  const { position, seed, baseline } = root, memo = new Map(), pairs = [];
  const first = design.continuationSeed + (seed - design.seed) * design.stride;
  for (let i = 0; i < design.samples; i++) {
    const stream = fairRollStream(first + i);
    const arms = [baseline, contender].map(action => {
      const card = toTail(position, action, stream);
      if (i === 0 || i === design.samples - 1) {
        let reference;
        suffixScore(position, action, stream, guide, p => {
          if (p.turnsRemaining === design.tail && p.rollsRemaining === 2) reference = p.scorecard;
        });
        assert.deepEqual(card, reference);
      }
      const key = JSON.stringify(card);
      if (!memo.has(key)) {
        const x = nativeProbe(binary, { scorecard: card, currentDice: [1, 2, 3, 4, 5],
          rollsRemaining: 2, turnsRemaining: design.tail }, design.cap, design.timeoutMs, { beforeRoll: true });
        assert.equal(x.status, 'SOLVED_INTEGER');
        assert.equal(x.turnStart.denominator, den);
        memo.set(key, x.turnStart.numerator);
      }
      return String(memo.get(key));
    });
    pairs.push(BigInt(arms[1])-BigInt(arms[0]));
  }
  return { seed, turns:position.turnsRemaining, first, distinctSolves: memo.size, deltas: pairs.map(String) };
}
function report(rows) {
  assert.equal(rows.length, roots.length);
  const means = new Map();
  let calls = 0;
  const groups={12:[],13:[],14:[]};
  for (const [i, row] of rows.entries()) {
    assert.equal(row.seed, roots[i].seed);
    assert.equal(row.turns,roots[i].position.turnsRemaining);
    assert.equal(row.first, design.continuationSeed + (row.seed - design.seed)*design.stride);
    assert.equal(row.deltas.length, design.samples);
    assert(row.distinctSolves <= 2 * design.samples && row.distinctSolves > 0);
    calls += row.distinctSolves;
    const gain = row.deltas.reduce((s, d) => {
      const n = BigInt(d);
      assert(n>=-64n*den && n<=64n*den);
      return s+n;
    },0n);
    const mean=Number(gain) / Number(den * BigInt(design.samples));
    means.set(row.seed, mean);
    groups[row.turns].push(mean);
  }
  const scores = [...means.values()];
  const includingZeros = Array.from({ length: design.games }, (_, i) => means.get(design.seed+i) ?? 0);
  return { solvedValues: calls, comparisons: rows.length * design.samples,
    signsByPrefix: [1,0,-1].map(s => scores.filter(v => Math.sign(v) === s).length),
    conditionalOnSwitch: summarize(scores),
    byTurn:Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,{n:v.length, stats:v.length?summarize(v):null}])),
    perTestedGame: summarize(includingZeros) };
}
const [mode, ...rest] = process.argv.slice(2);
if (mode === '--manifest') console.log(JSON.stringify({ roots, counts }));
else if (mode === '--offsets') console.log(roots.map((_, i) => i).join(' '));
else if (mode === '--merge') {
  const rows = rest.map(load);
  console.log('{"design":' + JSON.stringify(design) + ',"counts":' + JSON.stringify(counts) +
    ',"rows":[\n' + rows.map(row=>JSON.stringify(row)).join(',\n') +
    '\n],"summary":' + JSON.stringify(report(rows), null, 2) + '}');
} else if (mode === '--frozen') {
  const r = file('choice25-stop-transfer-results');
  assert.deepEqual(r.design, design); assert.deepEqual(r.counts, counts); assert.deepEqual(r.summary, report(r.rows));
  console.log('PASS: independent incidence, common streams, exact tail and game-level unit of analysis');
} else {
  const root = roots[Number(rest[0])];
  const r = evaluate(mode, root);
  if (process.env.ORACLE_PROGRESS) console.error(r.seed, r.distinctSolves);
  console.log(JSON.stringify(r));
}
