import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calculateScore } from '../../src/logic/scoring.js';
import { actionId,applyScore } from './rollout-screen.mjs';
import { delta,features,predict } from './afterstate-score-model.mjs';

const frozen=JSON.parse(readFileSync(new URL('./afterstate-score-audit-results.json',import.meta.url)));
export const threshold=frozen.cfg.threshold;
export function pickScoring(p,v1){
  assert.equal(v1.type,'SCORE_NOW');
  const baseline=features(applyScore(p.scorecard,p.currentDice,v1));
  let choice=v1,gap=0;
  for(const category of CATEGORIES.filter(c=>p.scorecard[c].includes(null))){
    const a={type:'SCORE_NOW',category,smallPoints:calculateScore(category,p.currentDice)??0};
    const value=predict(frozen.summary.model,delta(features(applyScore(p.scorecard,p.currentDice,a)),baseline));
    if(value>gap||(value===gap&&value>0&&actionId(a).localeCompare(actionId(choice))<0)){choice=a;gap=value;}
  }
  return gap>=threshold?{choice,gap}:{choice:v1,gap:0};
}
