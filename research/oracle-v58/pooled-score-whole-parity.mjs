import assert from 'node:assert/strict';
import {root,panel} from './causal-score-panels.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';

const {guide}=cachedV1Guide(256), r=root(3920000000,guide);
const seed=4000000000+(18-r.t)*16, binary=process.argv[2];
const exactPool=panel(binary,r,seed,16,guide).sums.map(x=>x.strong);
const halves=[0,8].map(i=>panel(binary,r,seed+i,8,guide).sums.map(x=>x.strong));
assert.deepEqual(exactPool,halves[0].map((x,i)=>x+halves[1][i]));
console.log('PASS: one 16-scenario panel equals the prior two pooled panels exactly.');
