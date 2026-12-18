import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calculateScore,calcTotals} from '../../src/logic/scoring.js';
import {DIST} from '../../src/logic/oracle/probabilities.js';
const hands=DIST[5].map(({values,prob})=>({w:Math.round(prob*7776),scores:CATEGORIES.map(c=>calculateScore(c,values)??0)}));
assert.equal(hands.reduce((s,h)=>s+h.w,0),7776);
function transitions(card){
 const out=new Map();
 for(const [i,c] of CATEGORIES.entries()){
  const slot=card[c].indexOf(null);if(slot<0)continue;
  for(const h of hands){
   const score=h.scores[i],id=i*100+score;
   if(!out.has(id)){
    const row=card[c].slice();row[slot]=score;out.set(id,{...card,[c]:row});
   }
  }
 }
 return out;
}
function bellman(values){
 let numerator=0;
 for(const h of hands){
  let best=-Infinity;
  for(const [i,score] of h.scores.entries())best=Math.max(best,values.get(i*100+score)??-Infinity);
  numerator+=best*h.w;
 }
 assert(Number.isSafeInteger(numerator));return numerator;
}
function one(card){
 const values=new Map();
 for(const [id,next] of transitions(card))values.set(id,calcTotals(next).totalBig);
 return bellman(values);
}
export function interaction(card){
 const values=new Map();
 for(const [id,next] of transitions(card))values.set(id,one(next));
 const two=bellman(values),single=one(card);
 return (two-2*7776*single+7776**2*calcTotals(card).totalBig)/7776**2;
}
