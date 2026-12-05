import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { recommend } from '../../src/logic/oracle/index.js';
import { uniqueSubsets } from '../../src/logic/oracle/probabilities.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { collectEarlierRoots,estimateEarlierContinuation,signedSuccessors,successorDistribution } from './earlier-last-hold.mjs';
import { DESIGN as PRIOR,acceptedId,selectChallenger,sharedScreen } from './earlier-hold-shortlist.mjs';
import { actionId } from './rollout-screen.mjs';

export const DESIGN=Object.freeze({...PRIOR,earlySeed:710000,middleSeed:711000,rootBase:23000000});

export function compareSlates(v1,all,screen,confirm){
  const short=all.slice(0,3);
  assert(all.length&&new Set(all).size===all.length&&!all.includes(v1));
  assert.deepEqual(screen.scores.map(s=>s.id),all);
  const nomination={
    all:selectChallenger(all,screen)?.id??null,
    short:selectChallenger(short,{scores:screen.scores.slice(0,3)})?.id??null,
  };
  const names=[...new Set(Object.values(nomination).filter(Boolean))];
  const reports=Object.fromEntries(names.map(id=>[id,confirm(id)]));
  const arm=name=>({
    nominated:nomination[name],
    chosen:acceptedId(v1,nomination[name],reports[nomination[name]]),
  });
  return {all:arm('all'),short:arm('short'),reports};
}

function studyPhase(phase){
  assert(['early','middle'].includes(phase));
  const roots=collectEarlierRoots(phase,DESIGN[phase+'Seed'],DESIGN[phase+'Turns'],DESIGN.count);
  return roots.map((row,i)=>{
    const {position,v1}=row;
    const engine=recommend(position);
    assert.equal(actionId(engine.actions[0]),v1);
    const feasible=evaluateFeasibleSchedule({...position,adaptiveTurns:2});
    const choices=feasible.actions.filter(a=>a.type==='REROLL'&&a.id!==v1).map(a=>a.id);
    // V1's UI list is truncated. Check the full legal enumeration
    // independently against its lower-level subset generator instead.
    const expected=uniqueSubsets(position.currentDice).filter(held=>held.length<5)
      .map(held=>actionId({type:'REROLL',held})).filter(id=>id!==v1).sort();
    assert.deepEqual(choices.slice().sort(),expected);
    const cache=new Map();
    const scorer=p=>{
      const key=p.currentDice.join('');
      if(!cache.has(key))cache.set(key,recommend(p).actions[0]);
      return cache.get(key);
    };
    const base=successorDistribution(position,v1,scorer);
    const slates=choices.map(id=>({id,signed:signedSuccessors(base,successorDistribution(position,id,scorer))}));
    const pathSeed=DESIGN.rootBase+(i+(phase==='middle'?DESIGN.count:0))*DESIGN.pathStride;
    const screen=sharedScreen(position,slates,DESIGN.screening,pathSeed);
    const arms=compareSlates(v1,choices,screen,id=>estimateEarlierContinuation(position,
      slates.find(s=>s.id===id).signed,pathSeed+512,DESIGN.confirm));
    if(process.env.ORACLE_PROGRESS) console.error(phase,row.seed,choices.length,screen.states,arms.all,arms.short);
    return {...row,choices,screen,arms};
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
  } else console.log(JSON.stringify({ rows:studyPhase(mode) }));
}
