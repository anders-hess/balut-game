import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { calculateScore } from '../../src/logic/scoring.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { pairedStats } from './midgame-gate-audit.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { actionId,pairedRollouts,suffixScore } from './rollout-screen.mjs';

export const scratch = (a)=>a?.type==='SCORE_NOW'&&(a.smallPoints??a.score)===0;
export const phase = (turns)=>turns>=20?'early':turns>=11?'middle':turns>=8?String(turns):null;
export function legalScratchIds(p){
  return CATEGORIES.filter(cat=>p.scorecard[cat].includes(null)&&(calculateScore(cat,p.currentDice)??0)===0)
    .map(cat=>'score:'+cat+':0');
}
function sampleRoots(){
  const target={early:8,middle:8,'8':4,'9':4,'10':4};
  const sampled=Object.fromEntries(Object.keys(target).map(k=>[k,[]]));
  for(let seed=620000;seed<620500&&Object.keys(target).some(k=>sampled[k].length<target[k]);seed++){
    const stream=fairRollStream(seed), seen=new Set();
    const opening={turnsRemaining:28,rollsRemaining:2,currentDice:stream[0][0],
      scorecard:Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]))};
    suffixScore(opening,fastV1Guide(opening),stream,fastV1Guide,(position,a)=>{
      const group=phase(position.turnsRemaining);
      if(!group||seen.has(group)||sampled[group].length>=target[group]||position.rollsRemaining!==0||
        !scratch(a)||legalScratchIds(position).length<2)return;
      seen.add(group);
      sampled[group].push({seed,position,baseline:actionId(a),group});
    });
  }
  for(const [k,v] of Object.entries(target))assert.equal(sampled[k].length,v,k);
  return Object.values(sampled).flat();
}

export function scratchRanking(feasible, baseline){
  const first=feasible.find(a=>a.id===baseline);
  assert(scratch(first),'baseline must scratch');
  const scr=feasible.filter(scratch);
  assert(scr.length>=2);
  return {winner:scr[0],alternate:scr.find(a=>a.id!==baseline),strict:scr[0].lower>first.lower};
}

export function exactScratchGrades(actions,den,legal,baseline,candidate){
  assert(legal.includes(baseline)&&legal.includes(candidate));
  assert(legal.every(id=>typeof actions[id]==='bigint'));
  const all=Object.values(actions).reduce((a,b)=>a>b?a:b);
  const local=legal.map(id=>actions[id]).reduce((a,b)=>a>b?a:b);
  const asBP=(q)=>Number(q)/Number(den);
  return {baselineIsBestScratch:actions[baseline]===local,candidateIsBestScratch:actions[candidate]===local,
    candidateIsGlobal:actions[candidate]===all, bestScratchIsGlobal:local===all,
    exactGain:asBP(actions[candidate]-actions[baseline]),scratchRegret:asBP(local-actions[baseline])};
}
function study(binary){
  const roots=sampleRoots(), rows=[];
  for(const [i,root] of roots.entries()){
    const {position,baseline,group}=root;
    assert.equal(baseline,actionId(recommend(position).actions[0]));
    const out=evaluateFeasibleSchedule({...position,adaptiveTurns:2});
    const {winner,alternate,strict}=scratchRanking(out.actions,baseline);
    const legal=legalScratchIds(position);
    assert.deepEqual(out.actions.filter(scratch).map(a=>a.id).sort(),legal.slice().sort());
    const row={...root,legal,winner:winner.id,alternate:alternate.id,strict};
    if(group==='early'||group==='middle'){
      const seedBase=17200000+i*1024;
      const base=out.actions.find(a=>a.id===baseline);
      const n=512;
      const {pairs}=pairedRollouts(position,base,alternate,n,seedBase,fastV1Guide);
      row.replay={n,seedBase,...pairedStats(pairs.map(p=>p.delta))};
    }else{
      const ex=nativeProbe(binary,position,100000,12000,{maxTurns:10});
      row.status=ex.status;
      if(ex.actions){
        assert.equal(ex.denominator,out.denominator);
        assert(out.actions.every(a=>a.lower<=ex.actions[a.id]));
        row.exact=exactScratchGrades(ex.actions,ex.denominator,legal,baseline,winner.id);
        row.exactAlternate=exactScratchGrades(ex.actions,ex.denominator,legal,baseline,alternate.id);
      }
    }
    if(process.env.ORACLE_PROGRESS) console.error(group,root.seed,baseline,row.alternate,row.status??row.replay.verdict);
    rows.push(row);
  }
  return rows;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  assert(process.argv[2]);
  const start=performance.now(), rows=study(process.argv[2]);
  console.log(JSON.stringify({rows,elapsedMs:Math.round(performance.now()-start)},null,2));
}
