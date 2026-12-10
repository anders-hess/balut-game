import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {applyReroll, fairRollStream, summarize} from './paired-benchmark.mjs';
import {choosePairedHold} from './paired-hold-policy.mjs';
import {actionId, applyScore} from './rollout-screen.mjs';

const bytes = readFileSync(new URL('./paired-hold-cloud-results.json', import.meta.url));
const fitHash = createHash('sha256').update(bytes).digest('hex');
assert.equal(fitHash, 'a9f81edceea8d8af9f4070ea8be9ae4690d220418e4d9be567c3ded1707b4813');
const fit = JSON.parse(bytes);
const first = 3812500000, games = 2048, tail = 4;
for (const [start,count] of Object.values(fit.splits)) assert(first >= start+count);
const phases = Object.keys(fit.phases);
function play(stream, guide, window) {
  let card = Object.fromEntries(CATEGORIES.map(c => [c,Array(4).fill(null)]));
  let eligible = 0, switches = 0;
  for (let t=28; t>tail; t--) {
    const rolls = stream[28-t];
    let dice = rolls[0];
    for (let n=0; n<3; n++) {
      const p = {scorecard:card,currentDice:dice,rollsRemaining:2-n,turnsRemaining:t};
      const base = guide(p);
      if (base.type==='SCORE_NOW') {
        card = applyScore(card,dice,base);
        break;
      }
      assert(n<2 && base.type==='REROLL');
      let choice = base;
      if (window && n===1 && window[0]<=t && t<=window[1]) {
        eligible++;
        choice = choosePairedHold(p,base,guide,fit);
        assert.equal(choice.type,'REROLL');
        if (actionId(choice)!==actionId(base)) switches++;
      }
      dice = applyReroll(dice,choice.held,rolls[n+1]);
    }
  }
  return {card,eligible,switches};
}

const rows = Object.fromEntries(phases.map(p=>[p,[]]));
const batchSize = 64;
for (let offset=0; offset<games; offset+=batchSize) {
  const cards=[], indices=new Map(), batch=[];
  function index(card) {
    const key=JSON.stringify(card);
    if (!indices.has(key)) {indices.set(key,cards.length);cards.push(card);}
    return indices.get(key);
  }
  for (let i=offset;i<Math.min(offset+batchSize,games);i++) {
    const stream=fairRollStream(first+i), {guide}=cachedV1Guide(128);
    const baseline=index(play(stream,guide).card);
    for (const phase of phases) {
      const {card,eligible,switches}=play(stream,guide,fit.phases[phase]);
      const candidate=index(card);
      if (!switches) assert.equal(candidate,baseline);
      batch.push({phase,baseline,candidate,eligible,switches});
    }
  }
  const {numerators,denominator}=boundaryBatchValues(process.argv[2],cards,tail);
  for (const {phase,baseline,candidate,eligible,switches} of batch) {
    const difference=numerators[candidate]-numerators[baseline];
    rows[phase].push({difference,gap:Number(difference)/Number(denominator),eligible,switches});
  }
}
function summary(sample) {
  assert.equal(sample.length,games);
  return {
    eligible:sample.reduce((s,r)=>s+r.eligible,0),
    switches:sample.reduce((s,r)=>s+r.switches,0),
    changedGames:sample.filter(r=>r.switches>0).length,
    exactNumeratorSum:String(sample.reduce((s,r)=>s+r.difference,0n)),
    ...summarize(sample.map(r=>r.gap))
  };
}
console.log(JSON.stringify({first,games,tail,fitHash,threshold:fit.threshold,windows:fit.phases,
  denominator:String(7776n**BigInt(3*tail)),
  summary:Object.fromEntries(phases.map(p=>[p,summary(rows[p])]))},null,2));
