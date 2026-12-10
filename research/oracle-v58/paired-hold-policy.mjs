import { uniqueSubsets } from '../../src/logic/oracle/probabilities.js';
import { expectedHold } from './afterstate-last-hold.mjs';
import { features, predict } from './afterstate-score-model.mjs';
import { actionId, applyScore } from './rollout-screen.mjs';

// Caller selects the phase and decision to intervene on. Use the fitted
// coefficients and threshold from the training report.
export function choosePairedHold(p, base, guide, {model,threshold}) {
  if (p.rollsRemaining!==1 || base.type!=='REROLL') return base;
  const values=new Map(), rolls=new Map();
  function value(dice) {
    const key=[...dice].sort().join('');
    if (!rolls.has(key)) {
      const action=guide({...p,currentDice:dice,rollsRemaining:0});
      const id=actionId(action);
      if (!values.has(id))
        values.set(id,predict(model,features(applyScore(p.scorecard,dice,action))));
      rolls.set(key,values.get(id));
    }
    return rolls.get(key);
  }
  let best=expectedHold(base.held,value)+threshold, choice=base;
  const ref=[...base.held].sort().join('');
  for (const held of uniqueSubsets(p.currentDice)) {
    if (held.length===5 || [...held].sort().join('')===ref) continue;
    const q=expectedHold(held,value);
    if (q>best) {best=q;choice={type:'REROLL',held};}
  }
  return choice;
}
