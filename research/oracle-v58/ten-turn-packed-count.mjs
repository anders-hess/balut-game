import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calcTotals } from '../../src/logic/scoring.js';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { reachFirstRoll } from './eight-turn-expectation.mjs';

const load=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const baseline=load('ten-turn-state-count');
const config={cap:baseline.config.cap,seedBase:812240100,fresh:32,archived:baseline.rows.length};
const seeds=[...baseline.rows.map(r=>r.seed),...Array.from({length:config.fresh},(_,i)=>config.seedBase+i)];
assert.equal(new Set(seeds).size,seeds.length);
function args(p,cap){
  const c=p.scorecard,{totalSmall,categoryTotals}=calcTotals(c);
  return [
    ...CATEGORIES.map(k=>c[k].filter(v=>v===null).length),
    ...['fours','fives','sixes','choice'].map(k=>categoryTotals[k]),
    ...['straight','fullHouse','balut'].map(k=>c[k].filter(v=>v>0).length),
    totalSmall,...p.currentDice,p.rollsRemaining,cap
  ].map(String);
}
function run(binary,argv){
  const start=performance.now();
  const r=spawnSync(binary,argv,{encoding:'utf8',timeout:8000});
  const ms=performance.now()-start;
  if(r.error)throw r.error;
  assert.equal(r.status,0,r.stderr);
  return {value:JSON.parse(r.stdout),ms};
}
const modes=['struct','packed','flat'];
function quantile(xs,q){return [...xs].sort((a,b)=>a-b)[Math.ceil(q*xs.length)-1];}
function summarize(rows){
  assert.deepEqual(rows.map(r=>r.seed),seeds);
  for(const [i,r] of rows.entries()){
    if(i<config.archived) {
      const {status,states}=baseline.rows[i].pre;
      assert.deepEqual(r.value,{status,states});
    }
    assert(['FITS_COUNT','EXCEEDS_COUNT'].includes(r.value.status));
    assert(Number.isInteger(r.value.states)&&r.value.states>0);
    if(r.value.status==='EXCEEDS_COUNT')assert.equal(r.value.states,config.cap+1);
    else assert(r.value.states<=config.cap);
    assert.deepEqual(Object.keys(r.ms).sort(),[...modes].sort());
    assert(Object.values(r.ms).every(v=>Number.isFinite(v)&&v>0));
    assert.equal(r.checked===true,i%8===0);
  }
  return {
    archived:config.archived,
    fresh:config.fresh,
    fits:rows.filter(r=>r.value.status==='FITS_COUNT').length,
    capped:rows.filter(r=>r.value.status==='EXCEEDS_COUNT').length,
    keyAudit:rows.filter(r=>r.checked).length,
    timing:Object.fromEntries(modes.map(name=>[name,{
      medianMs:quantile(rows.map(r=>r.ms[name]),.5),
      p95Ms:quantile(rows.map(r=>r.ms[name]),.95),
      cappedMedianMs:quantile(rows.filter(r=>r.value.status==='EXCEEDS_COUNT').map(r=>r.ms[name]),.5)
    }]))
  };
}
if(process.argv[2]==='--frozen'){
  const f=load('ten-turn-packed-count');
  assert.deepEqual(f.config,config);
  assert.deepEqual(f.summary,summarize(f.rows));
  console.log('PASS: frozen packed count parity and accounting');
}else{
  const binaries=process.argv.slice(2);
  assert.equal(binaries.length,4);
  const {guide}=cachedV1Guide();
  const rows=seeds.map((seed,i)=>{
    const argv=args(reachFirstRoll(seed,guide,10,i%16===0),config.cap);
    const outputs={}, ms={};
    for(let j=0;j<modes.length;j++){
      const n=(j+i)%modes.length,name=modes[n];
      ({value:outputs[name],ms:ms[name]}=run(binaries[n],argv));
    }
    const value=outputs.struct;
    assert.deepEqual(outputs.packed,value);
    assert.deepEqual(outputs.flat,value);
    const checked=i%8===0;
    if(checked)assert.deepEqual(run(binaries[3],argv).value,value);
    return {seed,value,ms,checked};
  });
  const result={config,summary:summarize(rows)};
  console.log(JSON.stringify(result,null,2).slice(0,-2)+',\n  "rows": [\n'+
    rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
