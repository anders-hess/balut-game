import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {DIST} from '../../src/logic/oracle/probabilities.js';
import {firstRollControl,fastV1Guide} from './fast-v1-guide.mjs';

for (const fill of [0,5,11,15]) {
  const scorecard=Object.fromEntries(CATEGORIES.map((x,i)=>[x,Array.from({length:4},(_,j)=>7*j+i<fill?0:null)]));
  const turnsRemaining=28-fill;
  const f=firstRollControl(scorecard,turnsRemaining);
  const q=DIST[5].map(({values:currentDice})=>fastV1Guide({scorecard,turnsRemaining,currentDice,rollsRemaining:2}).bpiv);
  const m=DIST[5].reduce((s,r,i)=>s+r.prob*q[i],0);
  assert(DIST[5].every((r,i)=>Math.abs(f(r.values)+m-q[i])<1e-12));
  assert(Math.abs(DIST[5].reduce((s,r)=>s+r.prob,0)-1)<1e-12);
}
console.log('Verified four opening-roll control tables against the unbatched v1 guide.');
