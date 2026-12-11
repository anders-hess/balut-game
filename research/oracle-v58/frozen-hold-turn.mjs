import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calculateScore} from '../../src/logic/scoring.js';
import {DIST,uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {applyReroll} from './paired-benchmark.mjs';
import {features} from './distill-hold-features.mjs';
import {applyScore} from './rollout-screen.mjs';

const frozen=JSON.parse(readFileSync(new URL('./exact-hold-distillation-results.json',import.meta.url))).models[1];
assert.equal(frozen.margin,0.05);
assert.equal(frozen.weights.length,31);
const key=d=>d.slice().sort().join('');
const rollIndex=new Map(DIST[5].map(({values},i)=>[key(values),i]));
function choose(p,base){
  const cats=CATEGORIES.filter(c=>p.scorecard[c].includes(null));
  const memory=new Map();
  const after=DIST[5].map(({values})=>Math.max(...cats.map(c=>{
    const score=calculateScore(c,values)??0,id=c+':'+score;
    if(!memory.has(id)) memory.set(id,features(p.scorecard,c,score)
      .reduce((a,v,i)=>a+v*frozen.weights[i],0));
    return memory.get(id);
  })));
  const holds=uniqueSubsets(p.currentDice).filter(h=>h.length<5);
  const q=holds.map(h=>DIST[5-h.length].reduce((r,{values,prob})=>
    r+Math.round(prob*7776)/7776*after[rollIndex.get(key([...h,...values]))],0));
  const ref=holds.findIndex(h=>key(h)===key(base.held));
  assert(ref>=0);
  const best=q.indexOf(Math.max(...q));
  return q[best]-q[ref]>=frozen.margin?holds[best]:base.held;
}

export function oneTurn(card,t,rolls,guide,intervene) {
  let dice=rolls[0], candidate=null;
  for(let left=2;left>=0;left--){
    const p={scorecard:card,currentDice:dice,turnsRemaining:28-t,rollsRemaining:left};
    const a=guide(p);
    if(a.type==='SCORE_NOW') return {card:applyScore(card,dice,a),candidate};
    assert(left>0&&a.type==='REROLL');
    let held=a.held;
    if(left===1&&t>=19) {
      const pick=choose(p,a);
      candidate={p,base:held,pick};
      if(intervene) held=pick;
    }
    dice=applyReroll(dice,held,rolls[3-left]);
  }
  throw Error('unscored turn');
}
