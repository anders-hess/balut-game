import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { calculateScore } from '../../src/logic/scoring.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { estimateEarlierContinuation,signedSuccessors } from './earlier-last-hold.mjs';
import { DESIGN as PRIOR,acceptedId,selectChallenger,sharedScreen } from './earlier-hold-shortlist.mjs';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { actionId,applyScore,suffixScore } from './rollout-screen.mjs';

export const DESIGN=Object.freeze({...PRIOR,count:10,earlySeed:720000,middleSeed:721000,rootBase:25000000});
export function positiveScores(position){
  assert.equal(position.rollsRemaining,0);
  return CATEGORIES.flatMap(category=>{
    if(!position.scorecard[category].includes(null))return [];
    const score=calculateScore(category,position.currentDice)??0;
    return score>0?[{type:'SCORE_NOW',category,score}]:[];
  });
}
export function forcedScore(position,action){
  assert.equal(position.rollsRemaining,0);
  assert.equal(action.type,'SCORE_NOW');
  assert((action.smallPoints??action.score)>0);
  return new Map([[actionId(action),{mass:7776,
    scorecard:applyScore(position.scorecard,position.currentDice,action)}]]);
}

function collect(phase){
  const n=DESIGN[phase+'Turns'],start=DESIGN[phase+'Seed'],rows=[];
  for(let seed=start;seed<start+500&&rows.length<DESIGN.count;seed++){
    const stream=fairRollStream(seed);
    const opening={turnsRemaining:28,rollsRemaining:2,currentDice:stream[0][0],
      scorecard:Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]))};
    suffixScore(opening,fastV1Guide(opening),stream,fastV1Guide,(position,act)=>{
      if(position.turnsRemaining===n&&position.rollsRemaining===0&&
        act.type==='SCORE_NOW'&&(act.smallPoints??act.score)>0&&positiveScores(position).length>=2)
        rows.push({position,seed,phase,v1:actionId(act)});
    });
  }
  assert.equal(rows.length,DESIGN.count);
  return rows;
}

function studyPhase(phase){
  assert(['early','middle'].includes(phase));
  return collect(phase).map((r,i)=>{
    const {position,v1}=r;
    assert.equal(actionId(recommend(position).actions[0]),v1);
    const options=positiveScores(position);
    const feasible=evaluateFeasibleSchedule({...position,adaptiveTurns:2});
    const ids=feasible.actions.filter(a=>a.score>0).map(a=>a.id);
    assert.deepEqual(ids.slice().sort(),options.map(actionId).sort());
    const alternatives=ids.filter(id=>id!==v1);
    const map=new Map(options.map(a=>[actionId(a),a]));
    const base=forcedScore(position,map.get(v1));
    const slates=alternatives.map(id=>({id,signed:signedSuccessors(base,forcedScore(position,map.get(id)))}));
    const seedBase=DESIGN.rootBase+(i+(phase==='middle'?DESIGN.count:0))*DESIGN.pathStride;
    const screen=sharedScreen(position,slates,DESIGN.screening,seedBase);
    const candidate=selectChallenger(alternatives,screen);
    const confirm=candidate?estimateEarlierContinuation(position,slates.find(s=>s.id===candidate.id).signed,
      seedBase+512,DESIGN.confirm):null;
    const chosen=acceptedId(v1,candidate?.id,confirm);
    if(process.env.ORACLE_PROGRESS) console.error(phase,r.seed,alternatives.length,screen.scores.map(s=>s.mean),candidate?.id,confirm?.mean,chosen);
    return {...r,alternatives,screen,nominated:candidate?.id??null,confirm,chosen};
  });
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [mode,...paths]=process.argv.slice(2);
  if(mode==='--merge'){
    const rows=paths.flatMap(p=>JSON.parse(readFileSync(p)).rows);
    assert.deepEqual(rows.map(x=>x.phase),[
      ...Array(DESIGN.count).fill('early'),...Array(DESIGN.count).fill('middle'),
    ]);
    console.log(JSON.stringify({design:DESIGN,rows},null,2));
  } else console.log(JSON.stringify({rows:studyPhase(mode)}));
}
