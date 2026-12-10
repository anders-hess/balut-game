import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { recommend } from '../../src/logic/oracle/index.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { collectEarlierRoots,estimateEarlierContinuation,signedSuccessors,successorDistribution } from './earlier-last-hold.mjs';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream,summarize } from './paired-benchmark.mjs';
import { actionId,suffixScore } from './rollout-screen.mjs';

export const DESIGN=Object.freeze({earlySeed:700000,middleSeed:701000,count:6,earlyTurns:22,middleTurns:16,
  screening:64,confirm:256,rootBase:22000000,pathStride:2048,minBP:0.10});
const D=7776;

export function sharedScreen(position,slates,n,seedBase){
  const cards=new Map();
  for(const {signed} of slates) for(const {id,scorecard} of signed){
    if(cards.has(id))assert.deepEqual(cards.get(id),scorecard);
    else cards.set(id,scorecard);
  }
  const results=new Map(slates.map(s=>[s.id,[]]));
  const next=position.turnsRemaining-1;
  for(let i=0;i<n;++i){
    const stream=fairRollStream(seedBase+i), starting=stream[28-next][0];
    const values=new Map();
    for(const [id,scorecard] of cards){
      const root={scorecard,currentDice:starting,rollsRemaining:2,turnsRemaining:next};
      values.set(id,suffixScore(root,fastV1Guide(root),stream,fastV1Guide));
    }
    for(const {id,signed} of slates){
      results.get(id).push(signed.reduce((s,x)=>s+x.diff*values.get(x.id),0)/D);
    }
  }
  return {states:cards.size,n,seedBase,scores:slates.map(s=>({id:s.id,...summarize(results.get(s.id))}))};
}

export function selectChallenger(slate,screen){
  const byId=new Map(slate.map((id,i)=>[id,i]));
  assert.equal(byId.size,screen.scores.length);
  assert(screen.scores.every(x=>byId.has(x.id)&&Number.isFinite(x.mean)));
  const top=screen.scores.slice().sort((a,b)=>b.mean-a.mean||byId.get(a.id)-byId.get(b.id))[0];
  return top&&top.mean>=DESIGN.minBP&&top.approx95?.[0]>0?top:null;
}

export function acceptedId(baseline,challenger,confirm) {
  return challenger && confirm?.verdict==='POSITIVE'?challenger:baseline;
}

function roots(phase){
  if(phase==='early')return collectEarlierRoots(phase,DESIGN.earlySeed,DESIGN.earlyTurns,DESIGN.count);
  assert.equal(phase,'middle');
  return collectEarlierRoots(phase,DESIGN.middleSeed,DESIGN.middleTurns,DESIGN.count);
}

function studyPhase(phase){
  return roots(phase).map((row,i)=>{
    const {position,v1}=row;
    assert.equal(actionId(recommend(position).actions[0]),v1);
    const feasible=evaluateFeasibleSchedule({...position,adaptiveTurns:2});
    const slate=feasible.actions.filter(a=>a.type==='REROLL'&&a.id!==v1).slice(0,3).map(a=>a.id);
    assert(slate.length);
    const cache=new Map();
    const scorer=p=>{
      const key=p.currentDice.join('');
      if(!cache.has(key))cache.set(key,recommend(p).actions[0]);
      return cache.get(key);
    };
    const base=successorDistribution(position,v1,scorer);
    const slates=slate.map(id=>({id,signed:signedSuccessors(base,successorDistribution(position,id,scorer))}));
    const pathSeed=DESIGN.rootBase+(i+(phase==='middle'?DESIGN.count:0))*DESIGN.pathStride;
    const screen=sharedScreen(position,slates,DESIGN.screening,pathSeed);
    const candidate=selectChallenger(slate,screen);
    const confirm=candidate?estimateEarlierContinuation(position,slates.find(s=>s.id===candidate.id).signed,
      pathSeed+512,DESIGN.confirm):null;
    const chosen=acceptedId(v1,candidate?.id,confirm);
    if(process.env.ORACLE_PROGRESS) console.error(phase,row.seed,screen.states,screen.scores.map(s=>s.mean.toFixed(3)),candidate?.id,confirm?.verdict);
    return {...row,slate,screen,nominated:candidate?.id??null,confirm,chosen};
  });
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [mode,...paths]=process.argv.slice(2);
  if(mode==='--merge'){
    const rows=paths.flatMap(p=>JSON.parse(readFileSync(p)).rows);
    assert.equal(rows.length,2*DESIGN.count);
    assert.deepEqual(rows.map(x=>x.phase),[
      ...Array(DESIGN.count).fill('early'),...Array(DESIGN.count).fill('middle'),
    ]);
    console.log(JSON.stringify({design:DESIGN,rows},null,2));
  } else console.log(JSON.stringify({ rows:studyPhase(mode) }));
}
