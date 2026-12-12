import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { DIST } from '../../src/logic/oracle/probabilities.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { boundaryBatchValues } from './boundary-batch-values.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { applyReroll,fairRollStream,summarize } from './paired-benchmark.mjs';
import { actionId,applyScore,suffixBoundary } from './rollout-screen.mjs';

const config={phases:[24,16],perCell:12,seed:4259001000,maxScan:2048,
  diceSeed:4240161000,pairs:24,tail:7,threshold:.10};
const D=7776n,tailDen=D**21n;
const {guide}=cachedV1Guide(512);
const read=p=>readFileSync(p,'utf8').trimEnd().split('\n').map(JSON.parse);
const midClass=a=>a.type==='SCORE_NOW'?'STOP':'ROLL';
const groups=Object.fromEntries(config.phases.flatMap(t=>['STOP','ROLL'].map(c=>[t+':'+c,[]])));
const [mode,...args]=process.argv.slice(2);

function lastDecision(seed,t){
  const card0=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  let card=card0;
  const stream=fairRollStream(seed);
  for(let turn=0;turn<=28-t;turn++){
    let dice=stream[turn][0];
    for(let j=0;j<3;j++){
      const p={scorecard:card,currentDice:dice,rollsRemaining:2-j,turnsRemaining:28-turn};
      const a=guide(p);
      if(turn===28-t&&j===1)return {p,a};
      if(a.type==='SCORE_NOW'){
        if(turn===28-t)return null;
        card=applyScore(card,dice,a);
        break;
      }
      assert(j<2);
      dice=applyReroll(dice,a.held,stream[turn][j+1]);
    }
  }
  throw Error('missing target turn');
}

function head(p,a,verify){
  const ui=recommend(p);
  assert.equal(actionId(ui.actions[0]),actionId(a));
  const stop=guide({...p,rollsRemaining:0});
  assert.equal(stop.type,'SCORE_NOW');
  if(midClass(a)==='STOP')assert.equal(actionId(stop),actionId(a));
  const hold=ui.actions.find(a=>a.type==='REROLL');
  assert(hold&&hold.held.length<5);
  if(midClass(a)==='ROLL')assert.equal(actionId(hold),actionId(a));
  const roll={type:'REROLL',held:hold.held};
  const fixed=evaluateFeasibleSchedule({...p,adaptiveTurns:1,withStopValues:true});
  assert.equal(fixed.status,'FEASIBLE_LOWER');
  function branch(dice){
    const c=guide({...p,currentDice:dice,rollsRemaining:0});
    const v=fixed.stopValues[actionId(c)];assert.equal(typeof v,'bigint');return v;
  }
  const favorable=D*branch(p.currentDice);
  let rollover=0n, mass=0n;
  const k=5-hold.held.length;
  for(const {values,prob} of DIST[k]){
    const weight=BigInt(Math.round(Number(D)*prob));assert(weight>0);
    mass+=weight;rollover+=weight*branch([...hold.held,...values]);
  }
  assert.equal(mass,D);
  if(verify){
    let brute=0n;
    for(let i=0;i<6**k;i++){
      const dice=Array.from({length:k},(_,j)=>Math.floor(i/6**j)%6+1);
      brute+=branch([...hold.held,...dice]);
    }
    assert.equal(brute*6n**BigInt(5-k),rollover);
  }
  return {stop,roll,
    scheduleRollMinusStop:Number(rollover-favorable)/Number(fixed.denominator),
    withinTurnD:String(fixed.denominator)};
}

if(mode==='nominate'){
  for(let i=0;i<config.maxScan&&!Object.values(groups).every(v=>v.length===config.perCell);i++){
    const seed=config.seed+i;
    for(const t of config.phases){
      const x=lastDecision(seed,t);if(!x)continue;
      const group=t+':'+midClass(x.a);
      if(groups[group].length>=config.perCell)continue;
      groups[group].push({seed,t,group,p:x.p,...head(x.p,x.a,groups[group].length===0)});
    }
  }
  for(const r of Object.values(groups)){
    assert.equal(r.length,config.perCell);
    r.forEach(x=>console.log(JSON.stringify(x)));
  }
}else if(mode==='measure'){
  const [binary,nominee,start,end]=args,rs=read(nominee);
  assert.equal(rs.length,4*config.perCell);
  for(let i=+start;i<+end;i++){
    const {p,stop,roll,...root}=rs[i];
    let numer=0n,cold=0,positive=0,negative=0;
    for(let j=0;j<config.pairs;j+=4){
      const cards=[];
      for(let k=j;k<j+4;k++){
        const s=fairRollStream(config.diceSeed+i*32+k);
        cards.push(suffixBoundary(p,stop,s,config.tail,guide),suffixBoundary(p,roll,s,config.tail,guide));
      }
      const q=boundaryBatchValues(binary,cards,config.tail);
      assert.equal(q.denominator,tailDen);
      if(i===+start&&j===0){
        assert.deepEqual(boundaryBatchValues(binary,cards,config.tail,{mode:'cold'}),q);
        cold+=cards.length;
      }
      for(let k=0;k<cards.length;k+=2){
        const d=q.numerators[k+1]-q.numerators[k];numer+=d;positive+=d>0n;negative+=d<0n;
      }
    }
    const sign=root.group.endsWith(':STOP')?1:-1;
    console.log(JSON.stringify({...root,stopId:actionId(stop),holdId:actionId(roll),
      flip:root.scheduleRollMinusStop*sign>=config.threshold,n:String(numer),cold,positive,negative}));
  }
}else{
  assert.equal(mode,'report');
  const rs=read(args[0]);assert.equal(rs.length,4*config.perCell);
  const out={config,cold:rs.reduce((s,r)=>s+r.cold,0)};
  const bp=r=>Number(BigInt(r.n))/Number(tailDen*BigInt(config.pairs));
  for(const r of rs)groups[r.group].push(r);
  for(const [cell,x] of Object.entries(groups)){
    assert.equal(x.length,config.perCell);
    assert(x.every((r,i)=>i===0||x[i-1].seed<r.seed));
    const s=cell.endsWith(':STOP')?1:-1;
    out[cell]={
      scheduleRollMinusStop:summarize(x.map(r=>r.scheduleRollMinusStop)),
      evaluationRollMinusStop:summarize(x.map(bp)),
      flipped:x.filter(r=>r.flip).length,
      flipVsV1:summarize(x.map(r=>r.flip?s*bp(r):0)),
      alternativesBeatingV1:x.filter(r=>s*bp(r)>0).length,
    };
  }
  console.log(JSON.stringify(out,null,2));
}
