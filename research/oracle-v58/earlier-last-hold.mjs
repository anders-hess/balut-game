import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { enumerateLastRoll } from './last-hold-continuation.mjs';
import { fairRollStream,summarize } from './paired-benchmark.mjs';
import { actionId,applyScore,suffixScore } from './rollout-screen.mjs';

export const DESIGN=Object.freeze({earlySeed:690000,middleSeed:691000,count:12,pairs:256,
  pathSeed:20000000,earlyTurns:22,middleTurns:16});
const SCALE=7776;

export function successorDistribution(position,id,scoreGuide=p=>recommend(p).actions[0]){
  const states=new Map();
  const {outcomes,weight}=enumerateLastRoll(position,id,p=>{
    const action=scoreGuide(p);
    assert.equal(action.type,'SCORE_NOW');
    const key=actionId(action), prior=states.get(key);
    if(prior)prior.mass++;
    else states.set(key,{mass:1,scorecard:applyScore(p.scorecard,p.currentDice,action)});
  });
  for(const entry of states.values()) entry.mass*=weight;
  assert.equal(outcomes*weight,SCALE);
  return states;
}

export function signedSuccessors(base,alt){
  const mass=side=>[...side.values()].reduce((s,x)=>s+x.mass,0);
  assert.equal(mass(base),SCALE);
  assert.equal(mass(alt),SCALE);
  const out=[];
  for(const id of new Set([...base.keys(),...alt.keys()])){
    const a=base.get(id), b=alt.get(id);
    if(a&&b)assert.deepEqual(a.scorecard,b.scorecard);
    const diff=(b?.mass??0)-(a?.mass??0);
    if(diff)out.push({id,diff,scorecard:(a??b).scorecard});
  }
  assert.equal(out.reduce((s,x)=>s+x.diff,0),0);
  return out;
}

export function collectEarlierRoots(phase,seedStart,turnsRemaining,count=DESIGN.count){
  assert(Number.isInteger(count) && count>0 && count<=50);
  const rows=[];
  for(let seed=seedStart;seed<seedStart+500&&rows.length<count;seed++){
    const stream=fairRollStream(seed);
    const opening={turnsRemaining:28,rollsRemaining:2,currentDice:stream[0][0],
      scorecard:Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]))};
    suffixScore(opening,fastV1Guide(opening),stream,fastV1Guide,(position,act)=>{
      if(position.turnsRemaining===turnsRemaining&&position.rollsRemaining===1&&act.type==='REROLL')
        rows.push({position,seed,phase,v1:actionId(act)});
    });
  }
  assert.equal(rows.length,count);
  return rows;
}

export function estimateEarlierContinuation(position,signed,seedBase,n=DESIGN.pairs){
  assert(Number.isInteger(n) && n>=2 && n<=1024);
  const next=position.turnsRemaining-1;
  const samples=Array.from({length:n},(_,i)=>{
    const stream=fairRollStream(seedBase+i), starting=stream[28-next][0];
    const weighted=signed.reduce((sum,{diff,scorecard})=>{
      const root={scorecard,currentDice:starting,rollsRemaining:2,turnsRemaining:next};
      return sum+diff*suffixScore(root,fastV1Guide(root),stream,fastV1Guide);
    },0);
    assert(Number.isSafeInteger(weighted));
    return weighted;
  });
  const v=samples.map(x=>x/SCALE);
  const r=summarize(v);
  const se=r.approx95?(r.approx95[1]-r.approx95[0])/3.92:null;
  const interval=se===null?null:[r.mean-3*se,r.mean+3*se];
  return {n:samples.length,seedBase,...r,interval,
    verdict:!interval?'UNRESOLVED':interval[0]>0.10?'POSITIVE':interval[1]<-0.10?'NEGATIVE':'UNRESOLVED',
    wins:v.filter(x=>x>0).length,ties:v.filter(x=>x===0).length,losses:v.filter(x=>x<0).length};
}

function study(){
  const sample=[...collectEarlierRoots('early',DESIGN.earlySeed,DESIGN.earlyTurns),
    ...collectEarlierRoots('middle',DESIGN.middleSeed,DESIGN.middleTurns)];
  return sample.map((row,i)=>{
    const {position,v1}=row;
    assert.equal(actionId(recommend(position).actions[0]),v1);
    const feasible=evaluateFeasibleSchedule({...position,adaptiveTurns:2});
    const best=feasible.actions.find(a=>a.type==='REROLL');
    const base=feasible.actions.find(a=>a.id===v1);
    assert(base&&best&&best.lower>=base.lower);
    const switched=best.lower>base.lower;
    const out={...row,nominee:best.id,switched,feasibleGapBP:Number(best.lower-base.lower)/Number(feasible.denominator)};
    if(!switched)return out;
    // Immediate scoring is the actual production engine; reuse only fully
    // identical ordered dice among the two enumerations for this root.
    const cache=new Map();
    const scorer=p=>{
      const key=p.currentDice.join('');
      if(!cache.has(key))cache.set(key,recommend(p).actions[0]);
      return cache.get(key);
    };
    const a=successorDistribution(position,v1,scorer), b=successorDistribution(position,best.id,scorer);
    const signed=signedSuccessors(a,b);
    const seedBase=DESIGN.pathSeed+i*1024;
    const result={...out,signed:signed.map(({id,diff})=>({id,diff})),baseSize:a.size,altSize:b.size,
      ...(signed.length?{estimated:estimateEarlierContinuation(position,signed,seedBase)}:{distributionTie:true})};
    if(process.env.ORACLE_PROGRESS) console.error(row.phase,row.seed,signed.length,result.estimated?.mean??0,result.estimated?.verdict);
    return result;
  });
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const start=performance.now(),rows=study();
  console.log(JSON.stringify({design:DESIGN,rows,elapsedMs:Math.round(performance.now()-start)},null,2));
}
