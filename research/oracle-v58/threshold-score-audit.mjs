import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { calcTotals } from '../../src/logic/scoring.js';
import { forcedScore,positiveScores } from './earlier-positive-scores.mjs';
import { estimateEarlierContinuation,signedSuccessors } from './earlier-last-hold.mjs';
import { DESIGN as PRIOR,acceptedId,selectChallenger,sharedScreen } from './earlier-hold-shortlist.mjs';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { actionId,applyScore,suffixScore } from './rollout-screen.mjs';

export const DESIGN=Object.freeze({seedStart:730000,seedStop:731000,turnMin:11,turnMax:14,count:8,
  screening:PRIOR.screening,confirm:PRIOR.confirm,rootBase:26000000,stride:2048});

export function classifyOptions(position) {
  const before=calcTotals(position.scorecard);
  return positiveScores(position).map(action=>{
    const {category}=action;
    const after=calcTotals(applyScore(position.scorecard,position.currentDice,action));
    const categoryBP=after.categoryBigPoints[category]-before.categoryBigPoints[category];
    const bonusBP=after.bonus-before.bonus;
    assert.equal(after.totalBig-before.totalBig,categoryBP+bonusBP);
    assert(categoryBP>=0&&bonusBP>=0);
    const family=categoryBP===0?'defer':category==='balut'?'perBalut':'bank';
    return {action,id:actionId(action),family,categoryBP,bonusBP};
  });
}

function collect(){
  const groups={bank:[],defer:[]};
  for(let seed=DESIGN.seedStart;seed<DESIGN.seedStop&&Object.values(groups).some(g=>g.length<DESIGN.count);seed++){
    const stream=fairRollStream(seed),seen=new Set();
    const opening={turnsRemaining:28,rollsRemaining:2,currentDice:stream[0][0],
      scorecard:Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]))};
    suffixScore(opening,fastV1Guide(opening),stream,fastV1Guide,(position,act)=>{
      if(position.turnsRemaining<DESIGN.turnMin||position.turnsRemaining>DESIGN.turnMax||
        position.rollsRemaining!==0||act.type!=='SCORE_NOW'||!(act.smallPoints??act.score))return;
      const options=classifyOptions(position),v1=actionId(act);
      const family=options.find(x=>x.id===v1)?.family;
      if(family!=='bank'&&family!=='defer')return;
      const other=family==='bank'?'defer':'bank';
      if(seen.has(family)||groups[family].length>=DESIGN.count||!options.some(x=>x.family===other))return;
      seen.add(family);
      groups[family].push({seed,position,v1,family});
    });
  }
  assert(Object.values(groups).every(g=>g.length===DESIGN.count));
  return [...groups.bank,...groups.defer];
}

function study(){
  return collect().map((row,i)=>{
    const {position,v1,family}=row;
    assert.equal(actionId(recommend(position).actions[0]),v1);
    const options=classifyOptions(position),inc=options.find(x=>x.id===v1);
    const candidateOptions=options.filter(x=>x.family===(family==='bank'?'defer':'bank'));
    const baseline=forcedScore(position,inc.action);
    const slates=candidateOptions.map(x=>({id:x.id,signed:signedSuccessors(baseline,forcedScore(position,x.action))}));
    const pathSeed=DESIGN.rootBase+i*DESIGN.stride;
    const screen=sharedScreen(position,slates,DESIGN.screening,pathSeed);
    const top=selectChallenger(slates.map(x=>x.id),screen);
    const confirm=top?estimateEarlierContinuation(position,slates.find(x=>x.id===top.id).signed,pathSeed+512,DESIGN.confirm):null;
    const nominate=top?candidateOptions.find(x=>x.id===top.id):null;
    const prefixDelta=nominate?nominate.categoryBP+nominate.bonusBP-inc.categoryBP-inc.bonusBP:null;
    const chosen=acceptedId(v1,top?.id,confirm);
    if(process.env.ORACLE_PROGRESS) console.error(family,row.seed,screen.scores.map(s=>s.mean),top?.id,confirm?.mean,chosen);
    return {...row,options:options.map(({action,...rest})=>rest),screen,nominated:top?.id??null,
      confirm,chosen,prefixDelta,futureDelta:nominate?confirm.mean-prefixDelta:null};
  });
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const start=performance.now(),rows=study();
  console.log(JSON.stringify({design:DESIGN,rows,elapsedMs:Math.round(performance.now()-start)},null,2));
}
