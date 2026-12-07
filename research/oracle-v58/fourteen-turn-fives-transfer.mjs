import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { classifyFivesScratch } from './fourteen-turn-fives-eligibility.mjs';
import { fairRollStream, summarize } from './paired-benchmark.mjs';
import { actionId, suffixScore } from './rollout-screen.mjs';
import { legalScratchIds } from './scratch-audit.mjs';

const load = name => JSON.parse(readFileSync(name));
const file = name => load(new URL('./' + name + '.json', import.meta.url));
const design = { seed:244000000, games:4096, paths:248000000, samples:128, stride:256, block:512 };
const prior = file('fourteen-turn-fives-audit-results').design;
assert(prior.seed+prior.seedWindow<=design.seed && design.seed+design.games<=design.paths);
assert(design.samples<=design.stride && design.games%design.block===0);
const { guide } = cachedV1Guide();
const scratch=name=>({type:'SCORE_NOW',category:name,smallPoints:0});
function collect(offset, size) {
  const roots=[];
  for(let seed=design.seed+offset;seed<design.seed+offset+size;seed++){
    const stream=fairRollStream(seed);
    const opening={turnsRemaining:28,rollsRemaining:2,currentDice:stream[0][0],
      scorecard:Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]))};
    suffixScore(opening,guide(opening),stream,guide,(position,action)=>{
      const info=classifyFivesScratch(position,actionId(action));
      if(!info)return;
      const legal=legalScratchIds(position);
      assert(legal.includes('score:straight:0'));
      const balut=legal.includes('score:balut:0');
      roots.push({seed,position,action,info,balut,balutSlots:position.scorecard.balut.filter(x=>x===null).length});
    });
  }
  return roots;
}
function evaluate({seed,position,action,info,balut,balutSlots}) {
  const first=design.paths+(seed-design.seed)*design.stride;
  const outcomes={};
  for(let i=0;i<design.samples;i++){
    const stream=fairRollStream(first+i);
    const base=suffixScore(position,action,stream,guide);
    const straight=suffixScore(position,scratch('straight'),stream,guide)-base;
    const balutDelta=balut?suffixScore(position,scratch('balut'),stream,guide)-base:null;
    const k=JSON.stringify([straight,balutDelta]);
    outcomes[k]=(outcomes[k]??0)+1;
  }
  return { seed,first,info,balut,balutSlots,outcomes };
}
function report(rows){
  const roots=collect(0,design.games);
  assert.equal(rows.length,roots.length);
  const c={};
  const candidates=['straight','balut','balutFinalSlot','balutMultiSlot','balutTight','balutLessTight','balutBonusKilledByFives'];
  const deltas=Object.fromEntries(candidates.map(k=>[k,new Map()]));
  for(const [i,row] of rows.entries()){
    const root=roots[i];
    for(const k of ['seed','info','balut','balutSlots'])assert.deepEqual(row[k],root[k]);
    assert.equal(row.first,design.paths+(row.seed-design.seed)*design.stride);
    const stratum=c[row.info.stratum]??={selected:0,balutLegal:0};
    ++stratum.selected;
    stratum.balutLegal+=Number(row.balut);
    let s=0,b=0,n=0;
    for(const [key,count] of Object.entries(row.outcomes)){
      const [x,y]=JSON.parse(key);
      assert(Number.isInteger(count)&&count>0&&Number.isInteger(x));
      assert(row.balut?Number.isInteger(y):y===null);
      s+=count*x; b+=count*(y??0); n+=count;
    }
    assert.equal(n,design.samples);
    deltas.straight.set(row.seed,s/n);
    if(row.balut){
      deltas.balut.set(row.seed,b/n);
      deltas[row.balutSlots===1?'balutFinalSlot':'balutMultiSlot'].set(row.seed,b/n);
      deltas[row.info.stratum==='tight'?'balutTight':'balutLessTight'].set(row.seed,b/n);
      if(row.info.after>row.info.afterMax)deltas.balutBonusKilledByFives.set(row.seed,b/n);
    }
  }
  const arms=Object.fromEntries(candidates.map(k=>{
    const d=deltas[k], conditional=[...d.values()];
    return [k,{n:d.size,signs:[1,0,-1].map(s=>conditional.filter(v=>Math.sign(v)===s).length),
      conditional:conditional.length?summarize(conditional):null,
      perPrefix:summarize(Array.from({length:design.games},(_,i)=>d.get(design.seed+i)??0))}];
  }));
  return { incidence:c,arms };
}
const [mode, ...rest] = process.argv.slice(2);
if(mode==='--offsets')console.log(Array.from({length:design.games/design.block},(_,i)=>i*design.block).join(' '));
else if(mode==='--merge'){
  const rows=rest.flatMap(load);
  console.log('{"design":'+JSON.stringify(design)+',"rows":[\n'+rows.map(row=>JSON.stringify(row)).join(',\n')+
    '\n],"summary":'+JSON.stringify(report(rows),null,2)+'}');
} else if(mode==='--frozen'){
  const r=file('fourteen-turn-fives-transfer-results');
  assert.deepEqual(r.design,design); assert.deepEqual(r.summary,report(r.rows));
  console.log('PASS: independent incidence, paired continuation paths and position-level uncertainty');
} else {
  assert.equal(rest.length,0);
  const rows=collect(Number(mode),design.block).map(evaluate);
  if(process.env.ORACLE_PROGRESS)console.error(mode,rows.length);
  console.log(JSON.stringify(rows));
}
