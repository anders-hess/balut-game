// Independent prefix loop: stop immediately when the five-turn decision is resolved.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll} from './paired-benchmark.mjs';
import {applyScore} from './rollout-screen.mjs';
const data=JSON.parse(gunzipSync(readFileSync(new URL('./exact-five-results.json.gz',import.meta.url))));
function screen(seed) {
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const {guide}=cachedV1Guide(64);
  for(const [turn,rolls] of fairRollStream(seed).entries()) {
    let dice=rolls[0];
    for(let left=2;left>=0;left--) {
      const action=guide({currentDice:dice,scorecard:card,rollsRemaining:left,turnsRemaining:28-turn});
      if(turn===23 && (left===1 || action.type==='SCORE_NOW'))
        return left===1 && action.type==='REROLL';
      if(action.type==='SCORE_NOW') {card=applyScore(card,dice,action);break;}
      dice=applyReroll(dice,action.held,rolls[3-left]);
    }
  }
  throw Error('missed target turn');
}
const selected=Array.from({length:256},(_,i)=>3840000000+i).filter(screen);
assert.deepEqual(selected,data.rows.map(r=>r.seed));
console.log('PASS: independently screened all 256 prefixes');
