import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {DIST, uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {advance} from './hold-label-prefix.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream} from './paired-benchmark.mjs';
import {actionId,applyScore} from './rollout-screen.mjs';

const key=dice=>[...dice].sort().join('');
export function collectHoldLabels(binary, rootSeed, firstContinuation, draws, late=false) {
  const {guide}=cachedV1Guide(256);
  const empty=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const root=advance(empty,0,fairRollStream(rootSeed),guide,late?[5,5]:[15,18]);
  if (!root.p) return null;
  const {p,turn,base}=root, successors=new Map(), rolls=new Map();
  function leaf(dice) {
    const k=key(dice);
    if (!rolls.has(k)) {
      const score=guide({...p,currentDice:dice,rollsRemaining:0});
      const id=actionId(score);
      if (!successors.has(id)) successors.set(id,applyScore(p.scorecard,dice,score));
      rolls.set(k,id);
    }
    return rolls.get(k);
  }
  const holds=uniqueSubsets(p.currentDice).filter(h=>h.length<5);
  const distributions=holds.map(held=>{
    const mass=new Map();
    for (const {values,prob} of DIST[5-held.length]) {
      const id=leaf([...held,...values]);
      const count=Math.round(prob*7776);
      assert(Math.abs(prob*7776-count)<1e-9);
      mass.set(id,(mass.get(id)??0)+count);
    }
    assert.equal([...mass.values()].reduce((a,b)=>a+b),7776);
    return mass;
  });
  const baseline=holds.findIndex(h=>key(h)===key(base.held));
  assert(baseline>=0);
  const samples=[];
  for (let j=0;j<draws;j++) {
    const stream=late?null:fairRollStream(firstContinuation+j);
    const cards=[...successors.values()].map(card=>late?card:advance(card,turn+1,stream,guide).card);
    const {numerators,denominator}=boundaryBatchValues(binary,cards,4);
    const values=new Map([...successors.keys()].map((id,k)=>[id,numerators[k]]));
    const q=distributions.map(d=>[...d].reduce((s,[id,n])=>s+BigInt(n)*values.get(id),0n));
    samples.push(q.map(x=>Number(x-q[baseline])/Number(7776n*denominator)));
  }
  return {rootSeed,turnsRemaining:p.turnsRemaining,dice:p.currentDice,card:p.scorecard,
    holds:holds.map(key),baseline,firstContinuation:late?null:firstContinuation,samples};
}
