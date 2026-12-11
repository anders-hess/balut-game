import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {fairRollStream,applyReroll} from './paired-benchmark.mjs';
import {applyScore} from './rollout-screen.mjs';

export function prefix(seed,guide,targetTurns=5) {
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  for(const [turn,rolls] of fairRollStream(seed).entries()) {
    let dice=rolls[0];
    for(let left=2;left>=0;left--) {
      const p={currentDice:dice,scorecard:card,rollsRemaining:left,turnsRemaining:28-turn};
      const a=guide(p);
      if(a.type==='SCORE_NOW') {
        if(p.turnsRemaining===targetTurns) return {p,a};
        card=applyScore(card,dice,a);
        break;
      }
      assert.equal(a.type,'REROLL');
      assert(left>0);
      dice=applyReroll(dice,a.held,rolls[3-left]);
    }
  }
  throw Error('missed target turn');
}
