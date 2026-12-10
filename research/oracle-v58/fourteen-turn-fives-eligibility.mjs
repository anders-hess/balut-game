import { calculateScore } from '../../src/logic/scoring.js';

const sum = values => values.reduce((a,b) => a+(b ?? 0),0);
export function classifyFivesScratch(position, action) {
  const { scorecard, currentDice, rollsRemaining } = position;
  if (position.turnsRemaining !== 14 || rollsRemaining !== 0 ||
      !['score:fives:5','score:fives:10'].includes(action)) return null;
  const slots = scorecard.fives.filter(v=>v === null).length;
  const needed = 65 - sum(scorecard.fives);
  const fiveScore = 5 * currentDice.filter(d=>d===5).length;
  const straightScore = calculateScore('straight',currentDice) ?? 0;
  if(slots < 2 || needed <= fiveScore || needed > 25*slots ||
      !scorecard.straight.includes(null) || straightScore) return null;
  const after = needed-fiveScore;
  return { stratum: after > 20*(slots-1) ? 'tight' : 'lessTight',
    slots, needed, fiveScore, after, afterMax:25*(slots-1),
    straightAlive:scorecard.straight.every(v=>v===null||v>0) };
}
