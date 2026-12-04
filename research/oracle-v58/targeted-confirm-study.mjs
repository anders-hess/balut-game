import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { actionId,pairedRollouts,suffixScore } from './rollout-screen.mjs';
import { extraDecision,EXTRA_PAIRS,targetedConfirm } from './targeted-confirm.mjs';

const read=(f)=>JSON.parse(readFileSync(new URL('./'+f,import.meta.url)));
const exact=read('nomination-audit-results.json').rows.filter(x=>x.actionNumerators);
const scoreA=(a)=>a?.type==='SCORE_NOW'&&(a.smallPoints??a.score)>0;
const fresh=[];
for(const seed of [613000,613001,613002,613003,613004,613005]) {
  const stream=fairRollStream(seed);
  const scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const opening={scorecard,currentDice:stream[0][0],rollsRemaining:2,turnsRemaining:28};
  const depths=[19,17,14,11], roots=new Map(depths.map(n=>[n,[]]));
  suffixScore(opening,fastV1Guide(opening),stream,fastV1Guide,(p)=>roots.get(p.turnsRemaining)?.push(p));
  for (const n of depths) {
    const choices=roots.get(n);
    const position=choices[Math.min((n+seed)%3,choices.length-1)];
    assert(position);
    fresh.push({seed,remaining:n,position});
  }
}
function run(roots,startSeed,restrict) {
  return roots.map((root,i)=>{
    const {position,seed,remaining}=root;
    const base=fastV1Guide(position), baseline=actionId(base);
    const row={seed,remaining,rollsRemaining:position.rollsRemaining,baseline};
    if(restrict&&!scoreA(base)) return {...row,ineligible:'V1_NOT_POSITIVE_SCORE'};
    const out=evaluateFeasibleSchedule({...position,adaptiveTurns:2});
    const byId=new Map(out.actions.map(a=>[a.id,a]));
    const nominee=out.actions.find(a=>a.id!==baseline);
    if(!nominee||(restrict&&!scoreA(nominee))) return {...row,ineligible:'NOMINEE_NOT_POSITIVE_SCORE'};
    row.comparison=targetedConfirm({baseline,nominee:nominee.id,screenSeed:startSeed+i*2048},
      (id,s)=>suffixScore(position,byId.get(id),fairRollStream(s),fastV1Guide));
    if(root.actionNumerators){
      assert.equal(root.baseline,baseline);
      const q=BigInt(root.actionNumerators[nominee.id])-BigInt(root.actionNumerators[baseline]);
      row.exactNomineeDirection=q>0n?1:q<0n?-1:0;
      row.exactNomineeGain=Number(q)/Number(BigInt(root.denominator));
    }
    if(process.env.ORACLE_PROGRESS) console.error(seed,remaining,row.comparison.next.status);
    return row;
  });
}
function totals(rows) {
  const tested=rows.filter(x=>x.comparison);
  const expanded=tested.filter(x=>x.comparison.next.independent);
  const changed=tested.filter(x=>x.comparison.next.chosen!==x.baseline);
  return {roots:rows.length,tested:tested.length,expanded:expanded.length,
    baselineOverrides:tested.filter(x=>x.comparison.previous.chosen!==x.baseline).length,
    extraOverrides:changed.filter(x=>x.comparison.next.status==='ACCEPT_EXTRA').length,
    exactGains:changed.filter(x=>x.exactNomineeDirection===1).length,
    exactLosses:changed.filter(x=>x.exactNomineeDirection===-1).length,
    exactTies:changed.filter(x=>x.exactNomineeDirection===0).length,
    baseMs:tested.reduce((s,x)=>s+x.comparison.baseMs,0),
    extraMs:expanded.reduce((s,x)=>s+x.comparison.extraMs,0),
    trajectories:tested.reduce((s,x)=>s+x.comparison.trajectories,0)};
}
function replayPrevious(rows,startSeed) {
  return rows.map(({seed,position,prior,baseline,nominee,exactNomineeGain},i)=>{
    const started=performance.now(), extraSeed=startSeed+i*1024;
    const out=evaluateFeasibleSchedule({...position,adaptiveTurns:2});
    const byId=new Map(out.actions.map(a=>[a.id,a]));
    const next=extraDecision(prior,baseline,(leader)=>{
      assert.equal(leader,nominee);
      return pairedRollouts(position,byId.get(baseline),byId.get(leader),
        EXTRA_PAIRS,extraSeed,fastV1Guide).pairs.map(({delta})=>delta);
    });
    return {seed,remaining:position.turnsRemaining,baseline,nominee,priorMean:prior.confirmed?.mean??null,
      previous:prior.chosen,next,extraSeed,extraMs:next.independent?Math.round(performance.now()-started):0,
      ...(exactNomineeGain===undefined?{}:{exactNomineeGain})};
  });
}
const labeledByKey=new Map(exact.map(x=>[x.seed+':'+x.remaining,x]));
const priorBoundary=read('shortlist-rollout-results.json').boundary.map(x=>{
  const label=labeledByKey.get(x.seed+':'+x.remaining);
  const {baseline,nominees,one}=x.screen;
  const gain=BigInt(label.actionNumerators[nominees[0]])-BigInt(label.actionNumerators[baseline]);
  return {seed:x.seed,position:x.position,prior:one,baseline,nominee:nominees[0],
    exactNomineeGain:Number(gain)/Number(BigInt(label.denominator))};
});
const priorMiddle=read('midgame-score-paired-results.json').pairs.filter(p=>p.diagnostic.screened)
  .map(({seed,diagnostic:{screened:s}})=>({seed,position:s.position,prior:s.screen,baseline:s.baseline,nominee:s.nominee}));
const boundary=run(exact,15300000,false);
const middle=run(fresh,15400000,true);
const archivedBoundary=replayPrevious(priorBoundary,15500000);
const archivedMiddle=replayPrevious(priorMiddle,15600000);
console.log(JSON.stringify({boundary,middle,archivedBoundary,archivedMiddle,
  summary:{boundary:totals(boundary),middle:totals(middle)}},null,2));
