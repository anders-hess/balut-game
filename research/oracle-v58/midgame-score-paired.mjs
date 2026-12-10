import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { makeDeepSolver, addTable } from './deep-paired-benchmark.mjs';
import { realizedDecomposition } from './extended-paired-benchmark.mjs';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream, play, summarize } from './paired-benchmark.mjs';
import { actionId, suffixScore } from './rollout-screen.mjs';
import { screenSlates } from './shortlist-rollout.mjs';

const checkpoints = new Set([11,14,17,19]);
const points = (a) => a.smallPoints ?? a.score;
export function makeMidgameScoringPolicy(seed) {
  let screened = null;
  let examined = 0;
  let withoutChallenger = 0;
  const choose = (position, v1) => {
    if (screened || !checkpoints.has(position.turnsRemaining) || v1.type !== 'SCORE_NOW' ||
      !(points(v1) > 0)) return null;
    examined++;
    const baseline = actionId(v1);
    assert.equal(actionId(fastV1Guide(position)),baseline);
    const out = evaluateFeasibleSchedule({ ...position,adaptiveTurns:2 });
    const map = new Map(out.actions.map((a)=>[a.id,a]));
    const nominee = out.actions.find((a)=>a.id!==baseline);
    // Evaluate the top feasible nominee as defined by the previous arm;
    // don't promote a lower-ranked move if the nominee is not a score.
    if (!nominee || nominee.type!=='SCORE_NOW' || !(points(nominee)>0)) {
      withoutChallenger++;
      return null;
    }
    const screenSeed = 14000000 + (seed - 610000) * 1024;
    const screen = screenSlates({baseline,nominees:[nominee.id],screenSeed,confirmSeed:screenSeed+256},
      (id,s)=>suffixScore(position,map.get(id),fairRollStream(s),fastV1Guide)).one;
    screened = { position,baseline,nominee:nominee.id,screen,screenSeed };
    return screen.chosen === baseline ? null : nominee;
  };
  return { choose, diagnostic:()=>({examined,withoutChallenger,screened}) };
}
const ids=(g,n=28)=>g.trace.slice(0,n).map((t)=>t.map(({id})=>id));
export function pairedScoring(commonSolver, games=24, seedBase=610000, makePolicy=makeMidgameScoringPolicy) {
  assert(Number.isInteger(games) && games>=1 && games<=100);
  assert(Number.isInteger(seedBase) && seedBase>=610000 && seedBase+games<1000000);
  const started=performance.now();
  const pairs=[];
  const phaseMetrics={v1:{},tail7:{},midScore:{}}, deepRoutes={tail7:{},midScore:{}};
  for(let i=0;i<games;i++){
    const seed=seedBase+i;
    const cache=new Map();
    const common=(p)=>{
      const key=JSON.stringify([p.scorecard,p.currentDice,p.rollsRemaining]);
      if(cache.has(key)) return cache.get(key);
      const value=commonSolver(p);
      if(value.status==='EXACT') cache.set(key,value);
      return value;
    };
    const stream=fairRollStream(seed);
    const v1=play(stream,'v1');
    const tail7=play(stream,'exact-tail',v1.trace,7,common);
    const policy=makePolicy(seed);
    const midScore=play(stream,'exact-tail',v1.trace,7,common,undefined,policy.choose);
    const diagnostic=policy.diagnostic();
    const test=diagnostic.screened;
    const changed=Boolean(test&&test.screen.chosen!==test.baseline);
    assert.deepEqual(ids(midScore,9),ids(tail7,9));
    const jointFailures=[...Object.values(tail7.deepRoutes),...Object.values(midScore.deepRoutes)]
      .reduce((n,x)=>n+x.stateLimit+x.timeout,0);
    if (!changed && !jointFailures) assert.deepEqual(ids(midScore),ids(tail7));
    if(changed){
      const t=28-test.position.turnsRemaining, step=2-test.position.rollsRemaining;
      assert.deepEqual(ids(midScore,t),ids(tail7,t));
      assert.deepEqual(ids(midScore)[t].slice(0,step),ids(tail7)[t].slice(0,step));
      assert.equal(tail7.trace[t][step].id,test.baseline);
      assert.equal(midScore.trace[t][step].id,test.screen.chosen);
    }
    const arms={v1,tail7,midScore};
    const scores={},byCategory={};
    for(const [name,game] of Object.entries(arms)){
      scores[name]=game.totalBig;
      byCategory[name]=realizedDecomposition(game);
      addTable(phaseMetrics[name],game.phases);
      if(name!=='v1') addTable(deepRoutes[name],game.deepRoutes);
    }
    pairs.push({seed,scores,byCategory,diagnostic,changed,jointFailures});
    if(process.env.ORACLE_PROGRESS) console.error('midscore',seed,scores,test?.nominee,changed);
  }
  const comparisons=Object.fromEntries([['midScore','tail7'],['midScore','v1'],['tail7','v1']].map(([a,b])=>{
    const d=pairs.map((p)=>p.scores[a]-p.scores[b]);
    return [a+'_vs_'+b,{...summarize(d),wins:d.filter(v=>v>0).length,
      ties:d.filter(v=>v===0).length,losses:d.filter(v=>v<0).length}];
  }));
  return {games,seedBase,pairs,phaseMetrics,deepRoutes,comparisons,elapsedMs:Math.round(performance.now()-started)};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [binary,count='24',seed='610000',cap='100000',timeout='12000']=process.argv.slice(2);
  assert(binary);
  const stateCap=Number(cap),timeoutMs=Number(timeout);
  const data=pairedScoring(makeDeepSolver(binary,stateCap,timeoutMs),Number(count),Number(seed));
  console.log(JSON.stringify({stateCap,timeoutMs,...data},null,2));
}
