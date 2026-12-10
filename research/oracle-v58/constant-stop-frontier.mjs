import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DESIGN } from './eleven-turn-frontier.mjs';
import { nativeProbe } from './native-tail-probe.mjs';

export const BUDGET=Object.freeze({cap:DESIGN.retryCap,timeoutMs:DESIGN.timeoutMs});
const load=p=>JSON.parse(readFileSync(p));
function run(base,fast,offset,count){
  const archive=load(new URL('./eleven-turn-frontier-results.json',import.meta.url));
  return archive.rows.slice(offset,offset+count).map((row,idx)=>{
    const i=idx+offset;
    const run=bin=>nativeProbe(bin,row.position,BUDGET.cap,BUDGET.timeoutMs,{maxTurns:11});
    let reference,opt;
    if(i%2){opt=run(fast); reference=run(base);}
    else {reference=run(base); opt=run(fast);}
    const jointlyExact=reference.status==='SOLVED_INTEGER'&&opt.status==='SOLVED_INTEGER';
    if(jointlyExact){
      assert.equal(reference.states,opt.states);
      assert.equal(reference.denominator,opt.denominator);
      assert.deepEqual(reference.actions,opt.actions);
    }
    const pack=({denominator,actions,...meta})=>actions?{
      ...meta,denominator:String(denominator),
      actions:Object.fromEntries(Object.entries(actions).map(([id,q])=>[id,String(q)])),
      regretBP:Number(Object.values(actions).reduce((a,b)=>a>b?a:b)-actions[row.v1])/Number(denominator),
    }:meta;
    if(process.env.ORACLE_PROGRESS) console.error(row.seed,reference.status,opt.status,opt.states,opt.constantStates);
    return {seed:row.seed,index:i,first:i%2?'optimized':'reference',jointlyExact,
      reference:pack(reference),optimized:pack(opt)};
  });
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [mode,...args]=process.argv.slice(2);
  if(mode==='--merge'){
    const rows=args.flatMap(f=>load(f).rows).sort((a,b)=>a.index-b.index);
    assert.deepEqual(rows.map(x=>x.index),Array.from({length:DESIGN.count},(_,i)=>i));
    console.log(JSON.stringify({budget:BUDGET,rows},null,2));
  }else console.log(JSON.stringify({rows:run(mode,args[0],Number(args[1]),Number(args[2]))}));
}
