import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { summarize } from './paired-benchmark.mjs';

const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const base=['twelve-turn-holdout','thirteen-turn-holdout','fourteen-turn-holdout'];
const retry13=new Map(file('thirteen-turn-holdout-retry').rows.map(r=>[r.seed,r.result]));
const budget13=new Map(file('thirteen-turn-budget').rows.map(r=>[r.seed,r]));
const refs=new Map();
for(const name of [...base,'thirteen-turn-holdout-retry','thirteen-turn-budget']){
  for(const {seed,result} of file(name+'-reference').rows){
    assert(!refs.has(seed));
    refs.set(seed,result);
  }
}
function complete(row){
  let r=row.result;
  for(const candidate of [retry13.get(row.seed),budget13.get(row.seed)?.base,budget13.get(row.seed)?.lattice]){
    if(candidate?.actions){
      assert(!r.actions||r.status==='SOLVED_INTEGER');
      if(r.actions)for(const k of ['actions','denominator','states'])assert.deepEqual(r[k],candidate[k]);
      r=candidate;
    }
  }
  if(r.actions){
    const ref=refs.get(row.seed);
    if(ref)for(const k of ['actions','denominator','states'])assert.deepEqual(r[k],ref[k]);
  }else assert(!refs.has(row.seed));
  return {...row,result:r,referenceChecked:refs.has(row.seed)};
}
const family=id=>id.startsWith('hold:')?'hold':id.endsWith(':0')?'scratch':'positive';
const timing=f=>f==='hold'?'hold':'stop';
function inspect(row){
  const r=row.result, stage=row.position.rollsRemaining;
  const meta={seed:row.seed,turns:row.position.turnsRemaining,stage,v1:row.v1,
    dice:row.position.currentDice,referenceChecked:row.referenceChecked};
  if(!r.actions)return {...meta,solved:false};
  const den=BigInt(r.denominator);
  assert.equal(den,7776n**BigInt(3*(meta.turns-1)+stage));
  const q=Object.entries(r.actions).map(([id,n])=>[id,BigInt(n)]);
  const best=moves=>{
    if(!moves.length)return null;
    const value=moves.reduce((a,[,x])=>x>a?x:a,moves[0][1]);
    return { value,ids:moves.filter(([,x])=>x===value).map(([id])=>id).sort() };
  };
  const names=['hold','positive','scratch'];
  const v1=BigInt(r.actions[row.v1]), f=family(row.v1), t=timing(f);
  const by=Object.fromEntries(names.map(k=>[k,best(q.filter(([id])=>family(id)===k))]));
  const sameTiming=best(q.filter(([id])=>timing(family(id))===t));
  const bestAll=best(q);
  const within=by[f].value-v1;
  const stopType=sameTiming.value-by[f].value;
  const when=bestAll.value-sameTiming.value;
  assert(within>=0n&&stopType>=0n&&when>=0n&&within+stopType+when===bestAll.value-v1);
  assert(stage>0||when===0n);
  assert(f!=='hold'||stopType===0n);
  const bp=n=>Number(n)/Number(den);
  const holdVsStop=by.hold?by.hold.value-best(q.filter(([id])=>timing(family(id))==='stop')).value:null;
  assert(Boolean(by.hold)===Boolean(stage));
  return {...meta,solved:true, family:f, best:bestAll.ids,
    candidates:Object.fromEntries(names.map(k=>[k,by[k]?{ids:by[k].ids,deltaVsV1:bp(by[k].value-v1)}:null])),
    holdVsStop:holdVsStop===null?null:bp(holdVsStop),
    components:{within:bp(within),stopType:bp(stopType),when:bp(when)},regret:bp(bestAll.value-v1)};
}
function stats(rows){
  const solved=rows.filter(r=>r.solved);
  const components={holdChoice:[],scoreCategory:[],scratchCategory:[],positiveVsScratch:[],whenToStop:[]};
  const forcedDirection={stopInsteadOfHold:0,holdInsteadOfStop:0};
  for(const r of solved){
    const {within,stopType,when}=r.components;
    components[{hold:'holdChoice',positive:'scoreCategory',scratch:'scratchCategory'}[r.family]].push(within);
    if(r.family!=='hold')components.positiveVsScratch.push(stopType);
    if(r.stage>0)components.whenToStop.push(when);
    if(when>0)forcedDirection[r.family==='hold'?'stopInsteadOfHold':'holdInsteadOfStop']++;
  }
  return {roots:rows.length,solved:solved.length,referenceChecked:solved.filter(r=>r.referenceChecked).length,
    strict:solved.filter(r=>r.regret>0).length,canReroll:solved.filter(r=>r.stage>0).length,forcedDirection,
    components:Object.fromEntries(Object.entries(components).map(([k,a])=>[k,{
      eligible:a.length,nonzero:a.filter(x=>x>0).length,sumBP:a.reduce((sum,x)=>sum+x,0),
      avg:a.length?summarize(a):null,
    }]))};
}
const rows=base.flatMap(name=>file(name).rows.map(complete).map(inspect));
assert.equal(rows.length,new Set(rows.map(r=>r.seed)).size);
const summary={all:stats(rows), byTurn:Object.fromEntries([12,13,14].map(t=>[t,stats(rows.filter(r=>r.turns===t))])),
  byStage:Object.fromEntries([0,1,2].map(s=>[s,stats(rows.filter(r=>r.stage===s))]))};
const artifact={sources:base,rows,summary};
if(process.argv[2]==='--frozen'){
  assert.deepEqual(artifact,file('exact-stop-hold-audit'));
  console.log('PASS: independent root cohorts, reference parity and exact additive error decomposition');
}else{
  console.log('{"sources":'+JSON.stringify(base)+',"rows":[\n'+rows.map(row=>JSON.stringify(row)).join(',\n')+
    '\n],"summary":'+JSON.stringify(summary,null,2)+'}');
}
