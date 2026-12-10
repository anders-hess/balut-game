import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { actionId,pairedRollouts,suffixScore } from './rollout-screen.mjs';
import { scoringNominees } from './scoring-nomination.mjs';
import { targetedConfirm } from './targeted-confirm.mjs';
import { pairedStats } from './midgame-gate-audit.mjs';
const read=(f)=>JSON.parse(readFileSync(new URL('./'+f,import.meta.url)));
const labeled=read('nomination-audit-results.json').rows.filter(x=>x.actionNumerators);
const roots=[];
for(let seed=616000;seed<616008;seed++){
  const stream=fairRollStream(seed);
  const opening={turnsRemaining:28,rollsRemaining:2,currentDice:stream[0][0],
    scorecard:Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]))};
  const depths=[19,17,14,11], all=new Map(depths.map(n=>[n,[]]));
  suffixScore(opening,fastV1Guide(opening),stream,fastV1Guide,(p)=>all.get(p.turnsRemaining)?.push(p));
  for(const remaining of depths) {
    const row=all.get(remaining);
    const position=row[Math.min((seed+remaining)%3,row.length-1)];
    assert(position);
    roots.push({seed,remaining,position});
  }
}
function compare(list,seedBase){
  return list.map((root,i)=>{
    const {position,seed,remaining}=root;
    const baseline=actionId(fastV1Guide(position));
    const feasible=evaluateFeasibleSchedule({...position,adaptiveTurns:2});
    const {original,scoreOnly,reason}=scoringNominees(feasible.actions,baseline);
    const row={seed,remaining,position,baseline,reason,original:original?.id??null,scoreOnly:scoreOnly?.id??null};
    if(!scoreOnly)return row;
    const byId=new Map(feasible.actions.map(a=>[a.id,a]));
    row.gate=targetedConfirm({baseline,nominee:scoreOnly.id,screenSeed:seedBase+i*2048},
      (id,s)=>suffixScore(position,byId.get(id),fairRollStream(s),fastV1Guide));
    if(root.actionNumerators){
      const best=Object.values(root.actionNumerators).map(BigInt).reduce((a,b)=>a>b?a:b);
      const n=BigInt(root.actionNumerators[scoreOnly.id]), b=BigInt(root.actionNumerators[baseline]);
      row.exact={direction:n>b?1:n===b?0:-1,optimal:n===best,
        gain:Number(n-b)/Number(BigInt(root.denominator))};
    } else if(reason==='NEWLY_ELIGIBLE'){
      const replicationSeed=16800000+i*1024;
      const {pairs}=pairedRollouts(position,byId.get(baseline),scoreOnly,512,replicationSeed,fastV1Guide);
      row.replay={n:pairs.length,seed:replicationSeed,...pairedStats(pairs.map(x=>x.delta))};
    }
    if(process.env.ORACLE_PROGRESS) console.error(seed,remaining,reason,row.gate.next.status,row.replay?.verdict);
    return row;
  });
}
function totals(rows){
  const count=(f)=>rows.filter(f).length;
  return {roots:rows.length,oldCoverage:count(x=>x.original),newCoverage:count(x=>x.scoreOnly),
    gateOverrides:count(x=>x.gate&&x.gate.next.chosen!==x.baseline),
    newlyEligibleOverrides:count(x=>x.reason==='NEWLY_ELIGIBLE'&&x.gate.next.chosen!==x.baseline),
    exactGainsNominated:count(x=>x.exact?.direction===1),exactLossesNominated:count(x=>x.exact?.direction===-1),
    newlyPositive:count(x=>x.replay?.verdict==='POSITIVE'),newlyNegative:count(x=>x.replay?.verdict==='NEGATIVE'),
    newlyUnresolved:count(x=>x.replay?.verdict==='UNRESOLVED')};
}
const boundary=compare(labeled,16100000),midgame=compare(roots,16200000);
console.log(JSON.stringify({boundary,midgame,summary:{boundary:totals(boundary),midgame:totals(midgame)}},null,2));
