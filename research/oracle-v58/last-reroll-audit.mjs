import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { actionId, suffixScore } from './rollout-screen.mjs';

export const DESIGN = Object.freeze({seedStart:660000, seedStop:660500,
  quota:4, turns:Object.freeze([8,9,10]), stateCap:100000, timeoutMs:12000});
function family(id) {
  if (/^hold:[0-5]{6}$/.test(id)) return 'hold';
  assert.match(id,/^score:[^:]+:\d+$/);
  return 'score';
}
export function exactContrast(values, baseline, nominees) {
  const entries = Object.entries(values);
  const families = {hold: [], score: []};
  for (const [id,q] of entries) {
    assert.equal(typeof q,'bigint');
    families[family(id)].push([id,q]);
  }
  for(const f of ['hold','score']){
    assert(families[f].length>0);
    assert(families[f].some(([id])=>id===nominees[f]));
  }
  assert(baseline in values);
  const max = xs=>xs.reduce((a,[,q])=>a>q?a:q,xs[0][1]);
  const h=max(families.hold), s=max(families.score), q=h>s?h:s;
  const baselineFamily=family(baseline);
  const opposite=baselineFamily==='hold'?'score':'hold';
  return {
    baselineFamily, bestFamily:h>s?'hold':s>h?'score':'tie',
    bestHold:families.hold.filter(([,v])=>v===h).map(([id])=>id).sort(),
    bestScore:families.score.filter(([,v])=>v===s).map(([id])=>id).sort(),
    familyMargin:h-s, baselineRegret:q-values[baseline],
    withinFamilyRegret:(baselineFamily==='hold'?h:s)-values[baseline],
    otherFamilyBestDelta:(opposite==='hold'?h:s)-values[baseline],
    nomineeHoldDelta:values[nominees.hold]-values[baseline],
    nomineeScoreDelta:values[nominees.score]-values[baseline],
  };
}

function collect() {
  const strata=new Map(DESIGN.turns.flatMap(n=>['hold','score'].map(f=>[`${n}:${f}`,[]])));
  for(let seed=DESIGN.seedStart;seed<DESIGN.seedStop&&[...strata.values()].some(xs=>xs.length<DESIGN.quota);seed++){
    const stream=fairRollStream(seed);
    const opening={turnsRemaining:28,rollsRemaining:2,currentDice:stream[0][0],
      scorecard:Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]))};
    suffixScore(opening,fastV1Guide(opening),stream,fastV1Guide,(position,act)=>{
      if(position.rollsRemaining!==1||!DESIGN.turns.includes(position.turnsRemaining))return;
      const baseline=actionId(act), f=family(baseline);
      const group=strata.get(`${position.turnsRemaining}:${f}`);
      if(group.length<DESIGN.quota) group.push({seed,position,baseline,family:f});
    });
  }
  assert([...strata.values()].every(xs=>xs.length===DESIGN.quota));
  return [...strata.values()].flat();
}

function study(binary) {
  return collect().map(root=>{
    const {position,baseline}=root;
    assert.equal(actionId(recommend(position).actions[0]),baseline);
    const out=evaluateFeasibleSchedule({...position,adaptiveTurns:2});
    const h=out.actions.find(a=>family(a.id)==='hold');
    const s=out.actions.find(a=>family(a.id)==='score');
    const nominees={hold:h.id,score:s.id};
    const screen=h.lower>s.lower?'hold':s.lower>h.lower?'score':'tie';
    const ex=nativeProbe(binary,position,DESIGN.stateCap,DESIGN.timeoutMs,{maxTurns:10});
    if(process.env.ORACLE_PROGRESS) console.error(position.turnsRemaining,root.seed,root.family,screen,ex.status);
    const row={...root,nominees,screen,status:ex.status};
    if(!ex.actions)return row;
    assert.equal(ex.denominator,out.denominator);
    assert(out.actions.every(a=>a.lower<=ex.actions[a.id]));
    const math=exactContrast(ex.actions,baseline,nominees);
    const exact=Object.fromEntries(Object.entries(math).map(([k,v])=>typeof v==='bigint'
      ? [k+'BP',Number(v)/Number(ex.denominator)]:[k,v]));
    return {...row,states:ex.states,exact};
  });
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  assert(process.argv[2]);
  const start=performance.now(),rows=study(process.argv[2]);
  console.log(JSON.stringify({design:DESIGN,rows,elapsedMs:Math.round(performance.now()-start)},null,2));
}
