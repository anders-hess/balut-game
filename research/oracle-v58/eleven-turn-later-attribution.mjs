import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { DIST } from '../../src/logic/oracle/probabilities.js';
import { calcTotals } from '../../src/logic/scoring.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { reachFirstRoll } from './eight-turn-expectation.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { applyReroll } from './paired-benchmark.mjs';
import { actionId } from './rollout-screen.mjs';
import { makeTurnPolicy } from './turn-policy-from-stops.mjs';
const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const reference=file('eleven-turn-later-proxy').rows;
const exact=file('eleven-turn-within-turn').rows;
const design={cap:500000,workers:8,timeoutMs:90000,arms:['two','agreeScore'],top:4};
const W=7776n,D=W**32n;
const bp=n=>Number(n)/Number(D);
const sum=items=>items.reduce((s,n)=>s+n,0n);
const sorted=d=>d.slice().sort((x,y)=>x-y);

function firstMass(dice,held){
  const out=new Map(),noise=Array(5);
  function visit(i){
    if(i===5){
      const values=applyReroll(dice,held,noise),key=values.join('');
      const saved=out.get(key);
      if(saved)saved.mass++;
      else out.set(key,{dice:values,mass:1n});
      return;
    }
    for(let d=1;d<=6;d++){noise[i]=d;visit(i+1);}
  }
  visit(0);
  assert.equal(sum([...out.values()].map(x=>x.mass)),W);
  return [...out.values()];
}
function finalOutcomes(held){
  const out=DIST[5-held.length].map(({values,prob})=>({
    dice:sorted([...held,...values]),mass:BigInt(Math.round(prob*Number(W))),
  }));
  assert.equal(sum(out.map(x=>x.mass)),W);
  return out;
}

function solve(binary,f,i){
  const b=exact[i];assert.equal(f.seed,b.seed);
  const {guide}=cachedV1Guide(),p=reachFirstRoll(f.seed,guide,11,i%8===0);
  const first=guide(p);assert.equal(actionId(first),b.base.id);
  assert.equal(first.type,'REROLL');
  const q=nativeProbe(binary,p,design.cap,design.timeoutMs,{maxTurns:11,withStopValues:true});
  assert.equal(q.status,'SOLVED_INTEGER');
  assert.equal(q.denominator,D);
  assert.equal(String(q.actions[b.base.id]),b.base.optimalLater);
  const stop=q.stopValues;
  const plans=[1,2].map(adaptiveTurns=>makeTurnPolicy(p.scorecard,evaluateFeasibleSchedule({
    ...p,rollsRemaining:1,adaptiveTurns,withStopValues:true,
  }).stopValues));
  function picks(dice,rolls){
    const pos={...p,currentDice:dice,rollsRemaining:rolls},v1=guide(pos);
    const [one,two]=plans.map(plan=>plan(pos,v1).action);
    const agreeScore=actionId(one)===actionId(two)&&v1.type==='SCORE_NOW'&&two.type==='SCORE_NOW'?two:v1;
    return {v1,two,agreeScore};
  }
  const last=new Map();
  const outcomeCache=new Map();
  const visitLast=dice=>{
    const key=dice.join('');
    if(!last.has(key))last.set(key,picks(dice,0));
    return last.get(key);
  };
  function after(a){
    if(a.type==='SCORE_NOW')return {value:stop[actionId(a)]*W,out:[]};
    const key=sorted(a.held).join('');
    if(!outcomeCache.has(key)){
      const out=finalOutcomes(a.held).map(({dice,mass})=>({actions:visitLast(dice),mass}));
      const value=sum(out.map(x=>stop[actionId(x.actions.v1)]*x.mass));
      outcomeCache.set(key,{value,out});
    }
    return outcomeCache.get(key);
  }
  const ledgers=Object.fromEntries(design.arms.map(a=>[a,new Map()]));
  const record=(arm,stage,from,to,weight,gain)=>{
    if(from===to){assert.equal(gain,0n);return;}
    const table=ledgers[arm],key=[stage,from,to].join('|'),value=table.get(key)??{stage,from,to,weight:0n,gain:0n};
    value.weight+=weight;value.gain+=gain*weight;table.set(key,value);
  };
  let baseline=0n;
  for(const {dice,mass} of firstMass(p.currentDice,first.held)){
    const choices=picks(dice,1),base=after(choices.v1);
    baseline+=mass*base.value;
    for(const arm of design.arms){
      const a=choices[arm],tail=after(a);
      record(arm,'penultimate',actionId(choices.v1),actionId(a),mass,tail.value-base.value);
      for(const {actions,mass:w} of tail.out){
        const from=actionId(actions.v1),to=actionId(actions[arm]);
        record(arm,'final',from,to,mass*w,stop[to]-stop[from]);
      }
    }
  }
  assert.equal(String(baseline),b.base.v1Later);
  const arms=Object.fromEntries(design.arms.map(arm=>{
    const rows=[...ledgers[arm].values()];
    const gain=sum(rows.map(x=>x.gain));
    assert.equal(String(gain+baseline),f.variants[arm]);
    const stages=Object.fromEntries(['penultimate','final'].map(s=>[s,String(sum(rows.filter(x=>x.stage===s).map(x=>x.gain)))]));
    const worst=rows.filter(x=>x.gain<0n).sort((a,b)=>a.gain<b.gain?-1:a.gain>b.gain?1:0).slice(0,design.top)
      .map(x=>({stage:x.stage,from:x.from,to:x.to,weight:String(x.weight),gain:String(x.gain)}));
    return [arm,{gain:String(gain),stages,worst,transitions:rows.length}];
  }));
  return {seed:f.seed,arms,...(i===reference.findIndex(r=>r.seed===812300709)?{
    scorecard:p.scorecard,rootDice:p.currentDice,totalSmall:calcTotals(p.scorecard).totalSmall}: {})};
}
function summary(rows){
  assert.deepEqual(rows.map(r=>r.seed),reference.map(f=>f.seed));
  return Object.fromEntries(design.arms.map(arm=>{
    const xs=rows.map((r,i)=>{
      const {gain,stages,worst}=r.arms[arm],second=BigInt(stages.penultimate),last=BigInt(stages.final);
      assert.equal(second+last,BigInt(gain));
      assert.equal(BigInt(gain),BigInt(reference[i].variants[arm])-BigInt(exact[i].base.v1Later));
      assert(worst.every(x=>BigInt(x.gain)<0n&&BigInt(x.weight)>0n));
      return {seed:r.seed,gain:BigInt(gain),second,last,worst};
    });
    const losses=xs.filter(r=>r.gain<0n).sort((a,b)=>a.gain<b.gain?-1:1);
    return [arm,{mean:bp(sum(xs.map(x=>x.gain)))/xs.length,
      meanPenultimate:bp(sum(xs.map(x=>x.second)))/xs.length,meanFinal:bp(sum(xs.map(x=>x.last)))/xs.length,
      losses:losses.map(x=>({seed:x.seed,gain:bp(x.gain),penultimate:bp(x.second),final:bp(x.last),
        worst:x.worst.map(w=>({...w,gain:bp(BigInt(w.gain)),visitProbability:Number(w.weight)/Number(w.stage==='penultimate'?W:W*W)}))}))}];
  }));
}
if(!isMainThread){
  const [binary,worker]=workerData;
  parentPort.postMessage(reference.flatMap((f,i)=>i%design.workers===worker?[solve(binary,f,i)]:[]));
}else if(process.argv[2]==='--frozen'){
  const f=file('eleven-turn-later-attribution');assert.deepEqual(f.design,design);
  assert.deepEqual(f.summary,summary(f.rows));console.log('PASS: frozen exact action-impact attribution');
}else{
  const args=process.argv.slice(2);assert.equal(args.length,1);
  const chunks=await Promise.all(Array.from({length:design.workers},(_,i)=>new Promise((res,rej)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:[args[0],i]});
    w.once('message',res);w.once('error',rej);w.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const keyed=new Map(chunks.flat().map(r=>[r.seed,r]));
  const rows=reference.map(f=>keyed.get(f.seed));
  console.log(JSON.stringify({design,summary:summary(rows)},null,2).slice(0,-2)+',\n  "rows": [\n'+
    rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
