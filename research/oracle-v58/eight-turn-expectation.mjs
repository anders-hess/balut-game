import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { DIST } from '../../src/logic/oracle/probabilities.js';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { applyReroll, fairRollStream, summarize } from './paired-benchmark.mjs';
import { actionId, applyScore } from './rollout-screen.mjs';
import { boundaryBatchValues } from './boundary-batch-values.mjs';
import { nativeProbe } from './native-tail-probe.mjs';

const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const D=7776n;
const design={seedBase:812081500,games:96,prefixSource:'eight-turn-paired',cap:250000,timeoutMs:12000};
const holdout={seedBase:812142700,games:128,prefixSource:null,cap:250000,timeoutMs:12000};
const total=(a)=>a.reduce((s,n)=>s+n,0n);
const sorted=dice=>dice.slice().sort((a,b)=>a-b);

export function reachFirstRoll(seed,guide,target,checkPrefix=false){
  assert(Number.isSafeInteger(target)&&target>=1&&target<=28);
  const targetIndex=28-target;
  const stream=fairRollStream(seed);
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  for(let turn=0;turn<targetIndex;turn++){
    let currentDice=stream[turn][0];
    const turnsRemaining=28-turn;
    for(let n=0;n<3;n++){
      const p={scorecard,currentDice,rollsRemaining:2-n,turnsRemaining};
      const a=guide(p);
      if(checkPrefix)assert.equal(actionId(a),actionId(recommend(p).actions[0]));
      if(a.type==='SCORE_NOW'){scorecard=applyScore(scorecard,currentDice,a);break;}
      currentDice=applyReroll(currentDice,a.held,stream[turn][n+1]);
    }
  }
  return {scorecard,currentDice:stream[targetIndex][0],rollsRemaining:2,turnsRemaining:target};
}

export function reachEighth(seed,guide,archived,i){
  const root=reachFirstRoll(seed,guide,8,i%24===0);
  let currentDice=root.currentDice;
  if(!archived)return root;
  const stream=fairRollStream(seed);
  for(let n=0;n<3;n++){
    const p={...root,currentDice,rollsRemaining:2-n};
    const a=guide(p);
    assert.equal(actionId(a),archived.moves[0][n]);
    if(a.type==='SCORE_NOW')break;
    currentDice=applyReroll(currentDice,a.held,stream[20][n+1]);
  }
  return root;
}

// Pad all branches to five fair dice per reroll. Preserve physical order
// before the penultimate V1 choice: tied holds can depend on that order.
// At the final scoring choice dice order is irrelevant (no holds).
export function v1TerminalMass(root,guide){
  const leaves=new Map(), stage1=new Map(), lastCache=new Map();
  const at=(currentDice,rollsRemaining)=>guide({...root,currentDice,rollsRemaining});
  function add(a,dice,count){
    const id=actionId(a);
    const prev=leaves.get(id);
    if(prev)prev.count+=count;
    else leaves.set(id,{card:applyScore(root.scorecard,dice,a),count});
  }
  const first=at(root.currentDice,2);
  if(first.type==='SCORE_NOW') add(first,root.currentDice,D*D);
  else {
    const held=first.held;
    const innovate=Array(5);
    function branch(i){
      if(i===5){
        const dice=applyReroll(root.currentDice,held,innovate), key=dice.join('');
        const p=stage1.get(key);
        if(p)p.count++;
        else stage1.set(key,{dice,count:1n});
        return;
      }
      for(let d=1;d<=6;d++){innovate[i]=d;branch(i+1);}
    }
    branch(0);
    assert.equal(total([...stage1.values()].map(x=>x.count)),D);
    for(const {dice,count} of stage1.values()){
      const a=at(dice,1);
      if(a.type==='SCORE_NOW'){add(a,dice,count*D);continue;}
      let w=0n;
      for(const {values,prob} of DIST[5-a.held.length]){
        const final=sorted([...a.held,...values]);
        const key=final.join('');
        if(!lastCache.has(key))lastCache.set(key,at(final,0));
        const mass=BigInt(Math.round(prob*Number(D)));
        w+=mass;
        add(lastCache.get(key),final,count*mass);
      }
      assert.equal(w,D);
    }
  }
  assert.equal(total([...leaves.values()].map(x=>x.count)),D*D);
  return {first:actionId(first),leaves,orderedRerollOutcomes:stage1.size};
}

function run(binary,batch,starts,config){
  return starts.map(({seed,archived,i})=>{
    const {guide}=cachedV1Guide();
    const root=reachEighth(seed,guide,archived,i);
    const ev=v1TerminalMass(root,guide);
    if(!archived)assert.equal(ev.first,actionId(recommend(root).actions[0]));
    const begin=performance.now();
    const ref=nativeProbe(binary,root,config.cap,config.timeoutMs,{maxTurns:10});
    const rootMs=performance.now()-begin;
    assert.equal(ref.status,'SOLVED_INTEGER');
    const exact=Object.values(ref.actions).reduce((a,b)=>a>b?a:b);
    const endpoints=[...ev.leaves.values()];
    const {denominator,numerators}=boundaryBatchValues(batch,endpoints.map(x=>x.card),7);
    assert.equal(denominator*D*D,ref.denominator);
    const current=total(endpoints.map((x,j)=>x.count*numerators[j]));
    const afterFirst=ref.actions[ev.first];
    assert(exact>=afterFirst&&afterFirst>=current);
    if(archived)assert.equal(exact>afterFirst,archived.firstRegret>0);
    return {seed,first:ev.first,terminalScores:endpoints.length,orderedRerollOutcomes:ev.orderedRerollOutcomes,
      baseline:String(current),v1FirstThenOptimal:String(afterFirst),optimal:String(exact),...(!archived?{states:ref.states,rootMs}:{})};
  });
}
function aggregate(rows,config){
  const den=D**23n, gains=[], first=[], later=[];
  let terminalScores=0, orderedRerollOutcomes=0;
  assert.equal(rows.length,config.games);
  rows.forEach((r,i)=>{
    assert.equal(r.seed,config.seedBase+i);
    const [a,b,c]=[r.baseline,r.v1FirstThenOptimal,r.optimal].map(BigInt);
    assert(c>=b&&b>=a);
    gains.push(Number(c-a)/Number(den));first.push(Number(c-b)/Number(den));later.push(Number(b-a)/Number(den));
    terminalScores+=r.terminalScores;orderedRerollOutcomes+=r.orderedRerollOutcomes;
  });
  const runtime=rows.map(r=>r.rootMs).sort((a,b)=>a-b);
  return {...(!config.prefixSource?{
    maxStates:Math.max(...rows.map(r=>r.states)),
    medianRootMs:(runtime[(runtime.length-1)>>1]+runtime[runtime.length>>1])/2,
    maxRootMs:runtime.at(-1)}:{}),denominator:String(den),terminalScores,orderedRerollOutcomes,
    strictBoards:gains.filter(x=>x>0).length,
    extraTurn:summarize(gains),firstChoice:summarize(first),afterFirst:summarize(later)};
}
function checkMass(){
  const scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const root={scorecard,currentDice:[1,2,3,4,5],rollsRemaining:2,turnsRemaining:8};
  const hold=held=>({type:'REROLL',held});
  const score=dice=>({type:'SCORE_NOW',category:'choice',score:dice.reduce((a,b)=>a+b,0)});
  assert.equal(v1TerminalMass(root,p=>score(p.currentDice)).leaves.get('score:choice:15').count,D*D);
  // Two ordered dice on the first reroll. Only when the left is higher
  // does this policy reroll the right die. Compare raw 6^3 enumeration
  // against the grouped/padded production integrator.
  const v=v1TerminalMass(root,({currentDice:d,rollsRemaining:r})=>
    r===2?hold([1,2,3]):r===1&&d[3]>d[4]?hold(d.slice(0,4)):score(d));
  const expected=new Map();
  for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++){
    const id='score:choice:'+(6+a+(a>b?c:b));
    expected.set(id,(expected.get(id)??0n)+D*D/216n);
  }
  assert.equal(v.orderedRerollOutcomes,36);
  assert.deepEqual(new Map([...v.leaves].map(([k,x])=>[k,x.count])),expected);
}
if(process.argv[1]===fileURLToPath(import.meta.url)&&!isMainThread)parentPort.postMessage(run(...workerData));
else if(process.argv[1]===fileURLToPath(import.meta.url)){
  const args=process.argv.slice(2);
  const independent=args[0]==='--holdout';
  const config=independent?holdout:design;
  const [binary,batch]=independent?args.slice(1):args;
  const resultName=independent?'eight-turn-expectation-holdout':'eight-turn-expectation';
  if(binary==='--frozen'){
    const a=file(resultName);
    assert.deepEqual(a.design,config);assert.deepEqual(a.summary,aggregate(a.rows,config));
    checkMass();
    const archived=config.prefixSource?file(config.prefixSource).rows:[];
    for(const [i,r] of (archived.length?a.rows:[]).entries()){
      assert.equal(r.first,archived[i].moves[0][0]);
      const first=Number(BigInt(r.optimal)-BigInt(r.v1FirstThenOptimal))/Number(BigInt(a.summary.denominator));
      assert(Math.abs(first-archived[i].firstRegret)<1e-14);
    }
    console.log('PASS: frozen exact eighth-turn expectations');
  } else {
    assert(binary&&batch);
    const recorded=config.prefixSource?file(config.prefixSource).rows:[];
    const cohort=Array.from({length:config.games},(_,i)=>({i,seed:config.seedBase+i,archived:recorded[i]}));
    const perWorker=cohort.length/8;
    const chunks=await Promise.all(Array.from({length:8},(_,i)=>new Promise((resolve,reject)=>{
      const w=new Worker(new URL(import.meta.url),{workerData:[binary,batch,cohort.slice(perWorker*i,perWorker*(i+1)),config]});
      w.once('message',resolve);w.once('error',reject);w.once('exit',c=>{if(c)reject(Error('worker '+c));});
    })));
    const rows=chunks.flat(),summary=aggregate(rows,config);
    console.log(JSON.stringify({design:config,summary},null,2).slice(0,-2)+',\n  "rows": [\n'+
      rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
  }
}
