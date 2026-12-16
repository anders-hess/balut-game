import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {calcTotals} from '../../src/logic/scoring.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {expanded} from './local-two-roll-zero-risk.mjs';
import {choose} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const cfg={prefixSeed:932301000,controlSeed:932401000,games:2048,workers:8,tail:7,reps:40};
const den=7776n**21n;
const {guide}=cachedV1Guide(1024);
function next(p){
  const a=guide(p);
  if(a.type!=='SCORE_NOW'||p.turnsRemaining<8||p.turnsRemaining>11)return expanded(p,a);
  const c=choose(p,a,0,1);
  return actionId(c)!==actionId(a)?c:slotOption(p,a,true);
}
function scan(){
  const counts={},groups={},games={};
  const faces={4:'fours',5:'fives',6:'sixes'};
  for(let i=0;i<cfg.games;i++){
    const seed=cfg.prefixSeed+i,stream=fairRollStream(seed),seen=new Set();
    let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
    for(let turn=0;turn<17;turn++){
      const turnsRemaining=28-turn;let currentDice=stream[turn][0];
      for(let j=0;j<3;j++){
        const p={scorecard,currentDice,rollsRemaining:2-j,turnsRemaining},a=next(p);
        if(j===1&&a.type==='REROLL'){
          const distinct=[...new Set(currentDice)];
          const pair=distinct.find(d=>currentDice.filter(v=>v===d).length===2);
          const lone=distinct.find(d=>d!==pair&&faces[d]&&scorecard[faces[d]].includes(null)
             &&scorecard[faces[d]].reduce((s,v)=>s+(v??0),0)<BIG_POINT_RULES[faces[d]].threshold);
          if(distinct.length===4&&pair>=4&&lone){
            // Unique high singleton: do not choose it based on evaluation.
            const highs=distinct.filter(d=>d!==pair&&faces[d]&&scorecard[faces[d]].includes(null)
              &&scorecard[faces[d]].reduce((s,v)=>s+(v??0),0)<BIG_POINT_RULES[faces[d]].threshold);
            if(highs.length===1){
              const two={type:'REROLL',held:[pair,pair]},three={type:'REROLL',held:[pair,pair,lone]};
              const mode=actionId(a)===actionId(two)?'pair':actionId(a)===actionId(three)?'plus':'other';
              const stratum=(turnsRemaining>=22?'opening':'middle')+'-'+mode;
              counts[stratum]=(counts[stratum]??0)+1;seen.add(stratum);
              if(stratum==='middle-plus'){
                const hash=Math.imul(seed^(turn*137),0x9e3779b1)>>>0;
                (groups[stratum]??=[]).push({seed,p,two,three,stratum,hash});
              }
            }
          }
        }
        if(a.type==='SCORE_NOW'){scorecard=applyScore(scorecard,currentDice,a);break;}
        assert(j<2);currentDice=applyReroll(currentDice,a.held,stream[turn][j+1]);
      }
    }
    for(const s of seen)games[s]=(games[s]??0)+1;
  }
  const all=groups['middle-plus'].filter(r=>r.p.scorecard.choice.includes(null)
    &&r.p.scorecard.choice.reduce((s,v)=>s+(v??0),0)<100);
  const groupsBySign={};
  for(const r of all){
    const value=a=>{
      const q=outcomes(r.p,a);
      return q.rows.reduce((s,o)=>s+o.n*choiceValue(applyScore(r.p.scorecard,o.p.currentDice,o.a)),0)/q.total;
    };
    r.pressure=2*(value(r.three)-value(r.two));
    // Frozen cutoffs: less than -0.02 predicts pair; greater than +0.02 predicts keep.
    const tag=r.pressure<-.02?'predict-pair':r.pressure>.02?'predict-plus':'neutral';
    (groupsBySign[tag]??=[]).push({...r,tag});
  }
  const strata=Object.fromEntries(Object.entries(groupsBySign).map(([k,v])=>[k,v.length]));
  const used=new Set();
  const roots=[];
  for(const tag of ['predict-pair','predict-plus','neutral']){
    let picked=0;
    for(const r of (groupsBySign[tag]??[]).sort((a,b)=>a.hash-b.hash)){
      if(used.has(r.seed))continue;
      used.add(r.seed);
      roots.push({...r,id:roots.length,reps:cfg.reps});
      if(++picked===(tag==='neutral'?2:5))break;
    }
  }
  assert(roots.some(r=>r.tag==='predict-pair'));
  assert(roots.some(r=>r.tag==='predict-plus'));
  return {roots,counts,games,strata};
}

// A ranking proxy only, not a calibrated probability. Its inputs are not
// fitted to the earlier scorecards or the new rollout results.
function choiceValue(card){
  const remaining=100-card.choice.reduce((s,v)=>s+(v??0),0), slots=card.choice.filter(v=>v===null).length;
  if(remaining<=0)return 1;
  if(!slots||remaining>30*slots)return 0;
  return 1/(1+Math.exp((remaining-24*slots)/(5*Math.sqrt(slots))));
}
function outcomes(root,action){
  const keep=[...action.held];
  const free=root.currentDice.flatMap((d,i)=>{const j=keep.indexOf(d);if(j<0)return [i];keep.splice(j,1);return [];});
  const total=6**free.length, byScore=new Map();
  for(let k=0;k<total;k++){
    const innov=Array(5).fill(1);
    free.forEach((index,j)=>innov[index]=1+Math.floor(k/6**j)%6);
    const dice=applyReroll(root.currentDice,action.held,innov);
    const p={...root,currentDice:dice,rollsRemaining:0},a=next(p),key=actionId(a);
    assert.equal(a.type,'SCORE_NOW');
    const old=byScore.get(key);
    if(old){
      assert.deepEqual(applyScore(root.scorecard,dice,a),applyScore(root.scorecard,old.p.currentDice,old.a));
      old.n++;
    }else byScore.set(key,{p,a,n:1,innov});
  }
  return {total,rows:[...byScore.values()]};
}
const key=card=>{
  const {categoryTotals,totalSmall}=calcTotals(card);
  return [...CATEGORIES.map(c=>card[c].filter(v=>v===null).length),
    ...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
    ...['straight','fullHouse','balut'].map(c=>card[c].filter(v=>v>0).length),totalSmall].join(',');
};
function bench(bin,roots){
  let endpoints=0,coldCount=0;
  const rows=roots.map(r=>{
    const actions=[r.two,r.three], opts=actions.map(a=>outcomes(r.p,a));
    assert.deepEqual(opts.map(x=>x.total),[216,36]);
    const cards=new Map();
    function intern(card){
      const k=key(card);
      if(!cards.has(k))cards.set(k,{index:cards.size,card});
      return cards.get(k).index;
    }
    const qs=Array.from({length:r.reps},(_,i)=>{
      const stream=fairRollStream(cfg.controlSeed+r.id*1024+i);
      return opts.map((q,m)=>q.rows.map(o=>{
        const board=suffixBoundary(o.p,o.a,stream,cfg.tail,next);
        if(i===0){
          const forced=structuredClone(stream);
          forced[28-r.p.turnsRemaining][2]=o.innov;
          assert.deepEqual(board,suffixBoundary(r.p,actions[m],forced,cfg.tail,next));
        }
        return intern(board);
      }));
    });
    const input=[...cards.values()].map(x=>x.card),nums=[];
    for(let i=0;i<input.length;i+=72){
      const batch=input.slice(i,i+72);
      const ex=boundaryBatchValues(bin,batch,cfg.tail,{mode:'shared',cap:100000,timeout:180000});
      const cold=boundaryBatchValues(bin,batch.slice(0,1),cfg.tail,{mode:'cold',cap:100000,timeout:180000});
      assert.equal(ex.denominator,den);assert.equal(ex.numerators[0],cold.numerators[0]);
      endpoints+=batch.length;coldCount++;nums.push(...ex.numerators);
    }
    const diffs=qs.map(ids=>{
      const sums=ids.map((arr,m)=>arr.reduce((s,id,k)=>s+nums[id]*BigInt(opts[m].rows[k].n),0n));
      return Number(6n*sums[1]-sums[0])/Number(216n*den);
    });
    const plusVsPair=summarize(diffs);
    const faces={4:'fours',5:'fives',6:'sixes'};
    const scoreMix=opts.map(q=>Object.fromEntries(q.rows.map(o=>[actionId(o.a),o.n])));
    return {seed:r.seed,reps:r.reps,tag:r.tag,pressure:r.pressure,
      numberRows:Object.fromEntries([r.two.held[0],r.three.held.at(-1)].map(f=>[faces[f],r.p.scorecard[faces[f]]])),
      choice:r.p.scorecard.choice,fullHouse:r.p.scorecard.fullHouse,scoreMix,id:r.id,stratum:r.stratum,turnsRemaining:r.p.turnsRemaining,dice:r.p.currentDice,
       pair:r.two.held,extra:r.three.held.at(-1),distinctScores:opts.map(x=>x.rows.length),plusVsPair};
  });
  return {rows,endpoints,coldCount};
}
if(!isMainThread)parentPort.postMessage(bench(...workerData));
else{
  const {roots,counts,games,strata}=scan();
  const bin=process.argv[2];assert(bin);
  console.error(JSON.stringify({counts,games,strata,seeds:roots.map(r=>r.seed)}));
  const chunks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[bin,roots.filter((r,i)=>i%cfg.workers===w)]});
    worker.once('message',resolve);worker.once('error',reject);worker.once('exit',c=>{if(c)reject(Error('worker '+c));});
  })));
  const rows=chunks.flatMap(c=>c.rows).sort((a,b)=>a.id-b.id);
  assert.equal(rows.length,roots.length);
  console.log(JSON.stringify({cfg,counts,games,strata,rows,
    endpoints:chunks.reduce((s,c)=>s+c.endpoints,0),cold:chunks.reduce((s,c)=>s+c.coldCount,0)},null,2));
}
