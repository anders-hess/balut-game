import assert from 'node:assert/strict';
import {applyReroll} from './paired-benchmark.mjs';
import {applyScore} from './rollout-screen.mjs';

// Stop at the first eligible v1 decision in the assigned window, or finish
// the prefix at the common exact boundary. All continuations follow v1.
export function advance(card, start, stream, guide, window) {
  for (let turn=start; turn<24; turn++) {
    let dice = stream[turn][0];
    for (let n=0; n<3; n++) {
      const p = {scorecard:card,currentDice:dice,turnsRemaining:28-turn,rollsRemaining:2-n};
      const chosen = guide(p);
      if (chosen.type === 'SCORE_NOW') {
        card = applyScore(card,dice,chosen);
        break;
      }
      assert(n<2);
      if (window && n===1 && p.turnsRemaining>=window[0] && p.turnsRemaining<=window[1])
        return {p,base:chosen,turn};
      dice = applyReroll(dice,chosen.held,stream[turn][n+1]);
    }
  }
  return {card};
}
