import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calculateScore,calcTotals} from '../../src/logic/scoring.js';
import {applyScore} from './rollout-screen.mjs';
import {prefix} from './five-turn-scoring-prefix.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';

const cap=250000;
const load=name=>readFileSync(new URL(name,import.meta.url),'utf8').trimEnd().split('\n').map(JSON.parse);
const roots=load('exact-category-eleven-budget-250k.jsonl');
const archive=load('oracle-eleven-reuse-after-cap-results.jsonl');
function evaluate({p,a},row){
  const open=CATEGORIES.filter(c=>p.scorecard[c].includes(null));
  const scores=open.map(c=>calculateScore(c,p.currentDice)??0);
  assert.deepEqual({open,scores,dice:p.currentDice,left:p.rollsRemaining,v1:open.indexOf(a.category)},
    {open:row.open,scores:row.scores,dice:row.dice,left:row.left,v1:row.v1});
  return open.map((c,j)=>{
    const card=applyScore(p.scorecard,p.currentDice,{type:'SCORE_NOW',category:c,score:scores[j]});
    const {categoryTotals,totalSmall}=calcTotals(card);
    const slots=CATEGORIES.map(c=>card[c].filter(x=>x===null).length);
    assert.equal(slots.reduce((a,b)=>a+b,0),10);
    return [...slots,...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
      ...['straight','fullHouse','balut'].map(c=>card[c].filter(x=>x>0).length),totalSmall,cap].join(' ');
  }).join('\n')+'\n';
}
for(const [i,row] of roots.entries()){
  assert.equal(row.seed,archive[i].seed);
  if(archive[i].full)continue;
  const {guide}=cachedV1Guide(256);
  const cards=evaluate(prefix(row.seed,guide,11),row).trimEnd().split('\n');
  console.log(JSON.stringify({seed:row.seed,cards}));
}
