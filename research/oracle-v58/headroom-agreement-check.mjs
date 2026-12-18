import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {price} from './last-roll-routes.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {actionId} from './rollout-screen.mjs';
import {uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
const {guide}=cachedV1Guide(512);
const {rows}=JSON.parse(readFileSync(new URL('./early-mid-headroom-results.json',import.meta.url)));
for(const phase of ['opening','midgame']){
 let covered=0,agree=0,v1Matches=0;
 for(const r of rows.filter(r=>r.phase===phase&&r.p)){
  const v1=guide(r.p);
  assert.equal(new Set(r.actions).size,uniqueSubsets(r.p.currentDice).filter(h=>h.length<5).length+1);
  v1Matches+=actionId(r.a)===actionId(v1);
  if(v1.type!=='SCORE_NOW'&&v1.held.length!==4)continue;
  covered++;
  const s=price(r.p,v1);agree+=s.base===s.chosen;
 }
 console.log(phase,{priorModelEligible:covered,priorModelAgrees:agree,v1Matches});
}
