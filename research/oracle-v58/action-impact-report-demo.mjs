import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { mathematicalReport,estimatedReport,renderDanish } from './action-impact-report.mjs';

const saved=JSON.parse(readFileSync(new URL('./fourteen-turn-holdout-results.json',import.meta.url)));
const {position,result}=saved.rows.find(x=>x.seed===236001002);
const opening={scorecard:Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)])),
  currentDice:[4,4,5,6,6],rollsRemaining:1,turnsRemaining:28};
const examples=[
  ['Eksakt eksempel: 14 runder tilbage',mathematicalReport(position,result)],
  ['Grænser i åbningen: 28 runder tilbage',mathematicalReport(opening)],
  ['Eksempel på estimat: 14 runder tilbage',estimatedReport(position,{samples:256,seed:280000000})],
];
console.log('# Oracle v2: Big Points for hvert valg\n\nPrototype til gennemgang. Ikke en del af Balut-appen.\n');
for(const [title,report] of examples){
  console.log('## '+title+'\n');
  console.log(renderDanish(report).replace(/^## /,'### '));
}
