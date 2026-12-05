import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { actionId,suffixScore } from './rollout-screen.mjs';

export const DESIGN=Object.freeze({turnsRemaining:11,rollsRemaining:0,seedStart:740000,seedStop:740500,
  count:8,initialCap:100000,retryCap:250000,timeoutMs:20000});

function collect() {
  const roots=[];
  for(let seed=DESIGN.seedStart;seed<DESIGN.seedStop&&roots.length<DESIGN.count;seed++){
    const stream=fairRollStream(seed);
    const opening={turnsRemaining:28,rollsRemaining:2,currentDice:stream[0][0],
      scorecard:Object.fromEntries(CATEGORIES.map(c=>[c,[null,null,null,null]]))};
    suffixScore(opening,fastV1Guide(opening),stream,fastV1Guide,(position,act)=>{
      if(position.turnsRemaining===DESIGN.turnsRemaining&&position.rollsRemaining===DESIGN.rollsRemaining)
        roots.push({seed,position,v1:actionId(act)});
    });
  }
  assert.equal(roots.length,DESIGN.count);
  return roots;
}

function pack({actions,denominator,...meta},v1){
  if(!actions)return meta;
  const best=Object.values(actions).reduce((a,b)=>a>b?a:b);
  assert(typeof actions[v1]==='bigint');
  return {...meta,actions:Object.fromEntries(Object.entries(actions).map(([id,q])=>[id,String(q)])),
    denominator:String(denominator),best:Object.keys(actions).filter(id=>actions[id]===best).sort(),
    v1RegretBP:Number(best-actions[v1])/Number(denominator)};
}

function run(binary,offset,count){
  return collect().slice(offset,offset+count).map(root=>{
    const {position,v1,seed}=root;
    assert.equal(actionId(recommend(position).actions[0]),v1);
    const solve=cap=>pack(nativeProbe(binary,position,cap,DESIGN.timeoutMs,{maxTurns:11}),v1);
    const initial=solve(DESIGN.initialCap);
    const retry=initial.status==='SOLVED_INTEGER'?null:solve(DESIGN.retryCap);
    if(process.env.ORACLE_PROGRESS) console.error(seed,initial.status,retry?.status,retry?.v1RegretBP??initial.v1RegretBP);
    return {...root,initial,retry};
  });
}
function verify(old,binary){
  const archive=JSON.parse(readFileSync(new URL('./scratch-score-contrast-results.json',import.meta.url)));
  const counts={8:2,9:2,10:1},rows=[];
  for(const [turns,n] of Object.entries(counts)){
    const selected=archive.rows.filter(r=>r.position.turnsRemaining===Number(turns)&&r.status==='SOLVED_INTEGER').slice(0,n);
    assert.equal(selected.length,n);
    for(const {seed,position} of selected){
      const a=nativeProbe(old,position,100000,12000,{maxTurns:10});
      const b=nativeProbe(binary,position,100000,12000,{maxTurns:11});
      assert.equal(a.status,'SOLVED_INTEGER');
      assert.equal(b.status,a.status);
      assert.equal(b.states,a.states);
      assert.equal(b.denominator,a.denominator);
      assert.deepEqual(b.actions,a.actions);
      rows.push({seed,turns:Number(turns),states:b.states,actions:Object.keys(b.actions).length});
    }
  }
  return rows;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [mode,...args]=process.argv.slice(2);
  if(mode==='--merge'){
    const [parityPath,...paths]=args,parity=JSON.parse(readFileSync(parityPath)).parity;
    const rows=paths.flatMap(p=>JSON.parse(readFileSync(p)).rows);
    assert.equal(rows.length,DESIGN.count);
    assert.equal(new Set(rows.map(r=>r.seed)).size,rows.length);
    console.log(JSON.stringify({design:DESIGN,parity,rows},null,2));
  }else if(mode==='--verify')console.log(JSON.stringify({parity:verify(...args)}));
  else console.log(JSON.stringify({rows:run(mode,Number(args[0]),Number(args[1]))}));
}
