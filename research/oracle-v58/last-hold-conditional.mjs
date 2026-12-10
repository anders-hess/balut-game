import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { DESIGN,makeFrozenHoldPolicy } from './last-hold-paired.mjs';
import { evaluateHeldPair } from './last-hold-continuation.mjs';
import { fairRollStream,play,summarize } from './paired-benchmark.mjs';
import { actionId,applyScore } from './rollout-screen.mjs';

export function reconstruct(seed){
  const {trace}=play(fairRollStream(seed),'v1');
  const turn=20, target=trace[turn][1];
  if(!target||target.action.type!=='REROLL')return null;
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,[null,null,null,null]]));
  for (const prior of trace.slice(0,turn)){
    const last=prior.at(-1);
    scorecard=applyScore(scorecard,last.dice,last.action);
  }
  return {position:{turnsRemaining:8,rollsRemaining:1,currentDice:target.dice.slice(),scorecard},
    baseline:target.action};
}

export function conditionalSummary(rows){
  assert(rows.length>0&&new Set(rows.map(r=>r.seed)).size===rows.length);
  const capped=rows.filter(r=>r.switched&&!r.exact);
  const solved=rows.filter(r=>r.switched&&r.exact);
  const labels=solved.map(r=>BigInt(r.exact.gainNumerator));
  const n=rows.length,den=solved.length?BigInt(solved[0].exact.denominator):1n;
  assert(den>0n&&solved.every(r=>BigInt(r.exact.denominator)===den));
  const base={roots:n,switched:solved.length+capped.length,solved:solved.length,capped:capped.map(r=>r.seed),
    gains:labels.filter(v=>v>0n).length,ties:labels.filter(v=>v===0n).length,losses:labels.filter(v=>v<0n).length};
  if(capped.length)return {...base,pairedConditional:null};
  const num=labels.reduce((s,v)=>s+v,0n),d=BigInt(n)*den;
  const values=rows.map(r=>r.switched?Number(BigInt(r.exact.gainNumerator))/Number(den):0);
  return {...base,pairedConditional:{...summarize(values),mean:Number(num)/Number(d),
    numerator:String(num),denominator:String(d)}};
}

function study(binary){
  const archive=JSON.parse(readFileSync(new URL('./last-hold-paired-results.json',import.meta.url)));
  assert.deepEqual(archive.design,DESIGN);
  assert.deepEqual(archive.pairs.map(r=>r.seed),Array.from({length:DESIGN.games},(_,i)=>DESIGN.seedBase+i));
  return archive.pairs.map(({seed,diagnostic,scores})=>{
    const realized=scores.gate-scores.tail7;
    const gate=diagnostic.tests.find(t=>t.switched);
    if(!gate){
      assert.equal(realized,0);
      return {seed,switched:false,realized};
    }
    const root=reconstruct(seed),policy=makeFrozenHoldPolicy();
    assert(root);
    policy.choose(root.position,root.baseline);
    assert.deepEqual(policy.diagnostic(),diagnostic);
    assert.equal(actionId(root.baseline),gate.baseline);
    const result=evaluateHeldPair(binary,root.position,gate,DESIGN);
    if(process.env.ORACLE_PROGRESS) console.error(seed,result.status,result.exact?.v1ScoringGainBP);
    return {seed,switched:true,realized,...result};
  });
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  assert(process.argv[2]);
  const start=performance.now(),rows=study(process.argv[2]);
  console.log(JSON.stringify({design:DESIGN,rows,summary:conditionalSummary(rows),
    elapsedMs:Math.round(performance.now()-start)},null,2));
}
