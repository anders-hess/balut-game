import assert from 'node:assert/strict';
import { calcTotals } from '../../src/logic/scoring.js';
import { trainingTable,wholeCardProjection } from './whole-card-value.mjs';

const traceA={fours:[12,12,16,16],fives:[10,20,20,15],sixes:[18,18,18,24],
  straight:[15,15,20,20],fullHouse:[13,15,20,24],choice:[20,20,25,25],balut:[0,0,0,0]};
const traceB={...traceA,fours:[12,12,12,12],choice:[20,20,24,30]};
const card={...traceA,fours:[12,12,16,null],choice:[20,20,25,null]};
const model=trainingTable([traceA,traceB]);
const terminal=(a,b)=>calcTotals({...card,fours:[12,12,16,a],choice:[20,20,25,b]}).totalBig;
for(const m of [null,32]){
  // Both ordinal alternatives initially have equal empirical mass.
  // The queried category profile appears only in trace A, so the
  // smoothed case gives A one additional observation on each row.
  const a=m===null?0.5:17/33,b=1-a;
  const pairs=[[[16,25],a*a],[[16,30],a*b],[[12,25],b*a],[[12,30],b*b]];
  const q=wholeCardProjection(card,model,m);
  const reference=pairs.reduce((s,[[x,y],w])=>s+w*terminal(x,y),0);
  assert(Math.abs(q.value-reference)<1e-10);
  assert(Math.abs(q.score('fours',16)-(a*terminal(16,25)+b*terminal(16,30)))<1e-10);
  assert(Math.abs(q.score('choice',25)-(a*terminal(16,25)+b*terminal(12,25)))<1e-10);
}
console.log('PASS: independent Cartesian reward check for ordinal and smoothed scorecard projections');
