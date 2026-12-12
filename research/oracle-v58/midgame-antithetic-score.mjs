import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {recommend} from '../../src/logic/oracle/index.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {reachFirstRoll} from './eight-turn-expectation.mjs';
import {applyReroll,fairRollStream,summarize} from './paired-benchmark.mjs';
import {actionId,suffixScore} from './rollout-screen.mjs';

const cfg={n:64,root:4259341000,propose:2193400000,validate:3193400000,stride:128,turns:16,nPropose:16,nEval:32,margin:0.25};
const complement=stream=>stream.map(turn=>turn.map(roll=>roll.map(d=>7-d)));
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
const varOf=xs=>xs.length<2?0:xs.reduce((a,x)=>a+(x-mean(xs))**2,0)/(xs.length-1);
const [mode,...args]=process.argv.slice(2);
if(mode==='measure'){
  const [start,end]=args.map(Number),{guide}=cachedV1Guide();
  const fixture=fairRollStream(123);
  assert.deepEqual(complement(complement(fixture)),fixture);
  assert(fixture.some((rolls,t)=>rolls.some((dice,j)=>dice.some((d,k)=>d!==complement(fixture)[t][j][k]))));
  for(let i=start;i<end;i++){
    const seed=cfg.root+i,dice=fairRollStream(seed);
    const first=reachFirstRoll(seed,guide,cfg.turns,i%16===0);
    let p=first,a;
    for(let j=0;j<3;j++){
      a=guide(p);
      if(a.type==='SCORE_NOW')break;
      assert(j<2);
      p={...p,rollsRemaining:p.rollsRemaining-1,
        currentDice:applyReroll(p.currentDice,a.held,dice[28-cfg.turns][j+1])};
    }
    const all=recommend(p).actions;
    assert.equal(actionId(all[0]),actionId(a));
    const b=a.smallPoints>0?all.find(x=>x.type==='SCORE_NOW'&&x.smallPoints>0&&x.category!==a.category):null;
    const base={seed,v1:actionId(a),rolls:p.rollsRemaining};
    if(!b){console.log(JSON.stringify({...base,eligible:false}));continue;}
    const contrast=stream=>suffixScore(p,b,stream,guide)-suffixScore(p,a,stream,guide);
    const draws=Array.from({length:cfg.nPropose},(_,j)=>fairRollStream(cfg.propose+i*cfg.stride+j));
    const ordinary=draws.map(contrast), mirrored=draws.slice(0,cfg.nPropose/2).map(s=>contrast(complement(s)));
    const same=ordinary.slice(0,mirrored.length);
    const antithetic=same.map((x,j)=>(x+mirrored[j])/2);
    const ordinaryClusters=same.map((x,j)=>(x+ordinary[j+same.length])/2);
    const test=mu=>mu>=cfg.margin;
    const accepted=[test(mean(ordinary)),test(mean(antithetic))];
    const heldout=accepted.some(Boolean)?Array.from({length:cfg.nEval},(_,j)=>contrast(fairRollStream(cfg.validate+i*cfg.stride+j))):null;
    const realized=accepted.some(Boolean)?contrast(dice):null;
    console.log(JSON.stringify({...base,eligible:true,b:actionId(b),ordinary,mirrored,accepted,
      gap:[mean(ordinary),mean(antithetic)],panelVar:[varOf(ordinaryClusters),varOf(antithetic)],
      heldout,realized}));
  }
}else{
  assert.equal(mode,'report');
  const rs=readFileSync(args[0],'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(rs.length,cfg.n);
  for(const [i,r] of rs.entries()){
    assert.equal(r.seed,cfg.root+i);
    if(!r.eligible)continue;
    assert(r.ordinary.length===cfg.nPropose&&r.mirrored.length===cfg.nPropose/2);
    assert.deepEqual(r.gap,[mean(r.ordinary),mean(r.ordinary.slice(0,r.mirrored.length).map((x,j)=>(x+r.mirrored[j])/2))]);
    assert.deepEqual(r.accepted,r.gap.map(x=>x>=cfg.margin));
    assert.equal(!!r.heldout,r.accepted.some(Boolean));
    if(r.heldout)assert.equal(r.heldout.length,cfg.nEval);
  }
  const eligible=rs.filter(r=>r.eligible);
  const arms=[0,1].map(k=>{
    const holdout=rs.map(r=>r.accepted?.[k]?mean(r.heldout):0);
    const realized=rs.map(r=>r.accepted?.[k]?r.realized:0);
    return {selected:rs.filter(r=>r.accepted?.[k]).length,holdout:summarize(holdout),
      realized:summarize(realized),holdoutSigns:[1,-1,0].map(s=>holdout.filter(x=>Math.sign(x)===s).length)};
  });
  const difference=rs.map(r=>r.heldout?(Number(r.accepted[1])-Number(r.accepted[0]))*mean(r.heldout):0);
  console.log(JSON.stringify({cfg,eligible:eligible.length,arms,rootPairedAntitheticMinusOrdinary:summarize(difference),
    varianceEqualBudget:[0,1].map(k=>mean(eligible.map(r=>r.panelVar[k]))),
    switches:{both:rs.filter(r=>r.accepted?.every(Boolean)).length,
      antitheticOnly:rs.filter(r=>r.accepted?.[1]&&!r.accepted[0]).length,
      ordinaryOnly:rs.filter(r=>r.accepted?.[0]&&!r.accepted[1]).length}},null,2));
}
