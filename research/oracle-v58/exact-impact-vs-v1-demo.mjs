import assert from 'node:assert/strict';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {reachFirstRoll} from './eight-turn-expectation.mjs';
import {nativeImpactVsV1,renderImpactVsV1Danish} from './exact-impact-vs-v1.mjs';

const [binary,seed='4259251032',turns='9',cap='250000']=process.argv.slice(2);
assert(binary, 'Pass the native integer solver binary as the first argument.');
const position=reachFirstRoll(Number(seed),cachedV1Guide().guide,Number(turns));
console.log('Terninger: '+position.currentDice.join(', ')+'. Ture tilbage: '+turns+'.\n');
console.log(renderImpactVsV1Danish(nativeImpactVsV1(binary,position,{cap:Number(cap)})));
