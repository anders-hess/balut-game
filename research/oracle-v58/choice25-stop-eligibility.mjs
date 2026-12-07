export const choice25 = Object.freeze({type:'SCORE_NOW',category:'choice',smallPoints:25});
export function eligibleChoice25(position, baseline) {
  return [12,13,14].includes(position.turnsRemaining) && position.rollsRemaining===1 &&
    position.scorecard.choice.includes(null) && baseline.type==='REROLL' &&
    position.currentDice.slice().sort().join('')==='44566';
}
