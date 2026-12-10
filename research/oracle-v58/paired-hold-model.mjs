import assert from 'node:assert/strict';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { DIST, uniqueSubsets } from '../../src/logic/oracle/probabilities.js';
import { features, delta, trainRidge, predict } from './afterstate-score-model.mjs';
import { boundaryBatchValues } from './boundary-batch-values.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream, applyReroll, summarize } from './paired-benchmark.mjs';
import { actionId, applyScore } from './rollout-screen.mjs';

const splits = {train:[3812400000,128], select:[3812410000,64], test:[3812420000,256]};
const phases = {opening:[22,24], midgame:[15,18]};
const holdKey = dice => [...dice].sort().join('');
const binary = process.argv[2];

// Stop at the first eligible v1 decision in the assigned window, or finish
// the prefix at the common exact boundary. All continuations follow v1.
function advance(card, start, stream, guide, window) {
  for (let turn=start; turn<24; turn++) {
    let dice = stream[turn][0];
    for (let n=0; n<3; n++) {
      const p = {scorecard:card,currentDice:dice,turnsRemaining:28-turn,rollsRemaining:2-n};
      const chosen = guide(p);
      if (chosen.type === 'SCORE_NOW') {
        card = applyScore(card,dice,chosen);
        break;
      }
      assert(n<2);
      if (window && n===1 && p.turnsRemaining>=window[0] && p.turnsRemaining<=window[1])
        return {p,base:chosen,turn};
      dice = applyReroll(dice,chosen.held,stream[turn][n+1]);
    }
  }
  return {card};
}

// Integrate the final roll for every hold. For each distinct scoring
// successor, use the same subsequent innovations before solving four turns.
function sample(seed, phase) {
  const stream = fairRollStream(seed);
  const {guide} = cachedV1Guide(128);
  const empty = Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const {p,base,turn} = advance(empty,0,stream,guide,phases[phase]);
  if (!p) return [];
  const leaves = new Map(), rolls = new Map();
  function leaf(dice) {
    const key = holdKey(dice);
    if (!rolls.has(key)) {
      const score = guide({...p,currentDice:dice,rollsRemaining:0});
      const id = actionId(score);
      if (!leaves.has(id)) {
        const card = applyScore(p.scorecard,dice,score);
        leaves.set(id,{x:features(card),card:advance(card,turn+1,stream,guide).card});
      }
      rolls.set(key,leaves.get(id));
    }
    return rolls.get(key);
  }
  const actions = uniqueSubsets(p.currentDice).filter(h=>h.length<5).map(held=>{
    const weights = new Map();
    for (const {values,prob} of DIST[5-held.length]) {
      const l = leaf([...held,...values]);
      weights.set(l,(weights.get(l)??0)+prob);
    }
    assert(Math.abs([...weights.values()].reduce((a,b)=>a+b,0)-1)<1e-12);
    return {held,weights};
  });
  const states = [...leaves.values()];
  const {numerators,denominator} = boundaryBatchValues(binary,states.map(l=>l.card),4);
  states.forEach((l,i)=>{l.y=Number(numerators[i])/Number(denominator);});
  for (const a of actions) {
    a.x = Array(states[0].x.length).fill(0);
    a.y = 0;
    for (const [l,w] of a.weights) {
      l.x.forEach((v,i)=>{a.x[i]+=w*v;});
      a.y += w*l.y;
    }
  }
  const ref = actions.find(a=>holdKey(a.held)===holdKey(base.held));
  assert(ref);
  return actions.filter(a=>a!==ref).map(a=>({x:delta(a.x,ref.x),y:a.y-ref.y,w:1/(actions.length-1)}));
}
function collect(split) {
  const [first,count] = splits[split];
  return Array.from({length:count},(_,i)=>{
    const phase = i%2?'midgame':'opening';
    return {phase,rows:sample(first+i,phase)};
  });
}
function evaluate(games, model, threshold) {
  const outcomes = games.map(({phase,rows})=>{
    let best = threshold, gap = 0, changed = false;
    for (const row of rows) {
      const q = predict(model,row.x);
      if (q>best) {best=q;gap=row.y;changed=true;}
    }
    return {phase,gap,changed};
  });
  return Object.fromEntries(['all',...Object.keys(phases)].map(phase=>{
    const group=outcomes.filter(r=>phase==='all'||r.phase===phase);
    return [phase,{n:group.length,changed:group.filter(r=>r.changed).length,...summarize(group.map(r=>r.gap))}];
  }));
}
const training=collect('train').flatMap(g=>g.rows);
const model=trainRidge(training);
const selection=collect('select');
const candidates=[0,.1,.25,.5].map(threshold=>({threshold,summary:evaluate(selection,model,threshold)}));
const selected=candidates.reduce((a,b)=>b.summary.all.mean>a.summary.all.mean?b:a);
const test=evaluate(collect('test'),model,selected.threshold);
console.log(JSON.stringify({splits,phases,trainingPairs:training.length,model,candidates,threshold:selected.threshold,test},null,2));
