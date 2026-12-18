import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calcTotals} from '../../src/logic/scoring.js';
import {interaction} from './two-hand-assignment.mjs';
// Single open category: ordered pairs of four-counts independently verify the Bellman scaling.
const c=Object.fromEntries(CATEGORIES.map(k=>[k,[0,0,0,0]]));c.fours=[20,20,null,null];
const freq=Array(6).fill(0);
for(let z=0;z<7776;z++){let v=z,n=0;for(let i=0;i<5;i++){n+=v%6===3;v=Math.floor(v/6);}freq[n]++;}
let one=0,two=0;
for(let a=0;a<=5;a++){
 one+=freq[a]*calcTotals({...c,fours:[20,20,4*a,null]}).totalBig;
 for(let b=0;b<=5;b++)two+=freq[a]*freq[b]*calcTotals({...c,fours:[20,20,4*a,4*b]}).totalBig;
}
assert.equal(interaction(c),(two-2*7776*one+7776**2*calcTotals(c).totalBig)/7776**2);
