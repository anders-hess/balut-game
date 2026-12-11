import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {getTargetColumn} from '../../src/logic/scoring.js';
import {reachFirstRoll} from './eight-turn-expectation.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {tenTurnScorePairValues,elevenTurnSuccessorBatchValues} from './boundary-batch-values.mjs';
const [row]=JSON.parse(readFileSync('eleven-turn-exact-score-pair-results.json')).rows;
const {scorecard}=reachFirstRoll(row.seed,cachedV1Guide().guide,11,true);
const cards=[row.from,row.to].map(id=>{
  const [,cat,s]=id.split(':'),card=structuredClone(scorecard);
  card[cat][getTargetColumn(card,cat,+s)]=+s;
  return card;
});
const opts={cap:250000,timeout:180000};
const cold=elevenTurnSuccessorBatchValues(process.argv[2],cards,opts);
assert.equal(cold.denominator,7776n**30n);
assert.deepEqual(cold.numerators.map(String),row.cold.n);
assert.deepEqual(tenTurnScorePairValues(process.argv[2],cards,{...opts,mode:'shared'}),cold);
