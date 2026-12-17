import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
import {calcTotals} from '../../src/logic/scoring.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {expanded} from './local-two-roll-zero-risk.mjs';
import {choose} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {features,delta,predict,trainRidge} from './afterstate-score-model.mjs';

const cfg={prefixBase:937801000,prefixGames:512,minTurns:12,suffixBase:937901000,
  trainPerCell:12,testPerCell:8,paths:40,workers:8,tail:7,ridge:.25};
const bands=['opening','midgame'], kinds=['route','other','scratch'];
const band=t=>t>=22?'opening':'midgame';
export function mix(x){
  x=Math.imul(x^(x>>>16),0x45d9f3b);
  x=Math.imul(x^(x>>>16),0x45d9f3b);
  return (x^(x>>>16))>>>0;
}
export function frozen(p,guide){
  const a=guide(p);
  if(a.type!=='SCORE_NOW'||p.turnsRemaining<8||p.turnsRemaining>11)return expanded(p,a);
  const c=choose(p,a,0,1);
  return actionId(c)!==actionId(a)?c:slotOption(p,a,true);
}
function options(p){
  return CATEGORIES.flatMap(category=>{
    const v=bpivScoreNow(category,p.currentDice,p.scorecard,p.turnsRemaining);
    return v?[{type:'SCORE_NOW',category,...v}]:[];
  }).sort((a,b)=>b.bpiv-a.bpiv);
}
function candidate(p,continuation,seed){
  const a=options(p);
  assert(a.length>1);
  const base=a[0],proposed=continuation(p);
  const alt=a.find(x=>actionId(x)===actionId(proposed));
  assert(alt);
  let kind,other;
  if(base.category==='sixes'&&alt.category==='choice'&&alt.smallPoints>0){
    kind='route'; other=alt;
  } else if(base.smallPoints>0){
    const small=a.find(x=>x.smallPoints===0);
    const pos=a.slice(1).find(x=>x.smallPoints>0);
    if(small&&base.bpiv-small.bpiv<=.40&&(!pos||mix(seed+p.turnsRemaining)%2===0)){
      kind='scratch';other=small;
    }else if(pos){kind='other'; other=alt!==base&&alt.smallPoints>0?alt:pos;}
  }
  if(!other)return null;
  const phase=band(p.turnsRemaining);
  return {seed,p,phase,kind,base,other,frozenAlt:alt===other,
    rank:mix(seed^Math.imul(p.turnsRemaining,0x26544357))};
}
function collect(){
  const {guide}=cachedV1Guide(512),continuation=p=>frozen(p,guide);
  const buckets=new Map(), seen=new Set(), seeds=new Set();
  for(let i=0;i<cfg.prefixGames;i++){
    const seed=cfg.prefixBase+i,seq=fairRollStream(seed);
    let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
    for(let t=0;t<=28-cfg.minTurns;t++){
      const turnsRemaining=28-t;let currentDice=seq[t][0];
      for(let j=0;j<3;j++){
        const p={scorecard,currentDice,rollsRemaining:2-j,turnsRemaining};
        const q=continuation(p);
        if(q.type==='SCORE_NOW'){
          // Only actual bank decisions. The alternative is forced now, not a held roll.
          // Skip the universally identical empty board.
          if(turnsRemaining<28){
            const r=candidate(p,continuation,seed);
            if(r){
              const key=r.phase+':'+r.kind+':'+((mix(seed^0x7226fb)&1)?'test':'train');
              if(!buckets.has(key))buckets.set(key,[]);
              buckets.get(key).push(r);
            }
          }
          scorecard=applyScore(scorecard,currentDice,q); break;
        }
        assert(j<2);
        currentDice=applyReroll(currentDice,q.held,seq[t][j+1]);
      }
    }
  }
  const out=[],census={};
  for(const phase of bands) for(const kind of kinds) for(const split of ['train','test']){
    const k=phase+':'+kind+':'+split, n=split==='train'?cfg.trainPerCell:cfg.testPerCell;
    const pool=buckets.get(k).sort((a,b)=>a.rank-b.rank||a.seed-b.seed);
    census[k]=pool.length;
    let used=0;
    for(const r of pool){
      const fingerprint=CATEGORIES.map(c=>r.p.scorecard[c].map(x=>x??-1).sort((a,b)=>a-b).join(',')).join('|');
      if(seen.has(fingerprint)||seeds.has(r.seed))continue;
      seen.add(fingerprint);seeds.add(r.seed);
      out.push({...r,split,index:out.length});
      if(++used===n)break;
    }
    assert.equal(used,n,k);
  }
  return {rows:out,census};
}
function label(bin,rows){
  const {guide}=cachedV1Guide(512),continuation=p=>frozen(p,guide);
  const den=7776n**BigInt(3*cfg.tail);
  return rows.map(r=>{
    const cards=new Map(),ordered=[],pairs=[];
    for(let j=0;j<cfg.paths;j++){
      const seq=fairRollStream(cfg.suffixBase+cfg.paths*r.index+j);
      pairs.push([r.base,r.other].map(a=>{
        const c=suffixBoundary(r.p,a,seq,cfg.tail,continuation),key=JSON.stringify(c);
        if(!cards.has(key)){cards.set(key,ordered.length);ordered.push(c);}
        return cards.get(key);
      }));
    }
    const ex=[];
    for(let j=0;j<ordered.length;j+=72){
      const batch=ordered.slice(j,j+72);
      const h=boundaryBatchValues(bin,batch,cfg.tail,{mode:'shared',cap:100000,timeout:180000});
      assert.equal(h.denominator,den);
      if(r.index%11===0&&j===0){
        const c=boundaryBatchValues(bin,batch.slice(0,1),cfg.tail,{mode:'cold',cap:100000});
        assert.equal(h.numerators[0],c.numerators[0]);
      }
      ex.push(...h.numerators);
    }
    const values=pairs.map(([a,b])=>Number(ex[b]-ex[a])/Number(den));
    const a=applyScore(r.p.scorecard,r.p.currentDice,r.base),b=applyScore(r.p.scorecard,r.p.currentDice,r.other);
    const y=summarize(values);
    if(r.index%12===0) console.error(JSON.stringify({labeledRoot:r.index,endpoints:ordered.length}));
    return {...r,y,values,a,b,endpoints:ordered.length};
  });
}
export function cardFeatures(c){
  const x=features(c),t=CATEGORIES.reduce((s,k)=>s+c[k].filter(v=>v===null).length,0);
  const {categoryTotals,totalSmall}=calcTotals(c);
  const free=CATEGORIES.map(k=>c[k].filter(v=>v===null).length);
  // Margins against a neutral pace proxy, not a game-theoretic probability.
  for(const [i,k] of CATEGORIES.entries()){
    if(BIG_POINT_RULES[k].type!=='sum')continue;
    const limit=BIG_POINT_RULES[k].threshold, n=free[i], sum=categoryTotals[k];
    const d=(sum+n*limit/4-limit)/Math.sqrt(n+1);
    x.push(Math.tanh(d/5),Math.tanh(d/15),Math.tanh(d/35),
      Math.tanh(d/15)*t/27);
  }
  for(const b of [300,350,400,450,500]){
    const pace=(totalSmall+15*t-b)/Math.sqrt(t+1);
    x.push(Math.tanh(pace/12),Math.tanh(pace/25));
  }
  return x;
}
const old=r=>r.other.bpiv-r.base.bpiv;
const fixed=r=>old(r)+.15*Number(r.kind==='route');
function summarizeFits(rows){
  const train=rows.filter(r=>r.split==='train'),test=rows.filter(r=>r.split==='test');
  const x=r=>delta(cardFeatures(r.b),cardFeatures(r.a));
  const model=trainRidge(train.map(r=>({x:x(r),y:r.y.mean-fixed(r),w:1})),cfg.ridge);
  const shared=trainRidge(train.map(r=>({x:x(r),y:r.y.mean,w:1})),cfg.ridge);
  const evals=test.map(r=>({...r,pred:{v1:old(r),fixed:fixed(r),
    residual:fixed(r)+predict(model,x(r)),shared:predict(shared,x(r))}}));
  const methods=['v1','fixed','residual','shared'];
  function group(z){
    const loss=(p,y)=>(p-y)**2;
    const result={roots:z.length,meanLabelSE:summarize(z.map(r=>{
      const s2=r.values.reduce((s,v)=>s+(v-r.y.mean)**2,0)/(r.values.length-1);
      return Math.sqrt(s2/r.values.length);
    })),meanAltValue:summarize(z.map(r=>r.y.mean)),methods:{}};
    for(const method of methods){
      const switches=z.filter(r=>r.pred[method]>1e-10);
      result.methods[method]={rmse:Math.sqrt(z.reduce((s,r)=>s+loss(r.pred[method],r.y.mean),0)/z.length),
        mseGainVsFixed:summarize(z.map(r=>loss(r.pred.fixed,r.y.mean)-loss(r.pred[method],r.y.mean))),
        switches:switches.length,switchGain:summarize(z.map(r=>r.pred[method]>1e-10?r.y.mean:0)),
        pairedGainVsFrozen:summarize(z.map(r=>(Number(r.pred[method]>1e-10)-Number(r.frozenAlt))*r.y.mean)),
        damaging:switches.filter(r=>r.y.approx95?.[1]<0).map(r=>[r.seed,r.p.turnsRemaining,r.y.mean])};
    }
    result.frozenSwitchGain=summarize(z.map(r=>r.frozenAlt?r.y.mean:0));
    return result;
  }
  return {models:{residual:model,shared},summary:Object.fromEntries([['all',group(evals)],...bands.map(b=>[b,group(evals.filter(r=>r.phase===b))]),...kinds.map(k=>[k,group(evals.filter(r=>r.kind===k))])]),
    predictions:evals.map(r=>({seed:r.seed,phase:r.phase,kind:r.kind,pred:r.pred,y:r.y.mean}))};
}

if(!isMainThread&&Array.isArray(workerData))parentPort.postMessage(label(...workerData));
else if(isMainThread&&process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
if(process.argv[2]==='--refit'){
  const source=JSON.parse(readFileSync(process.argv[3],'utf8'));
  const census=source.census;
  const rows=source.rows??process.argv.slice(4).flatMap(f=>JSON.parse(readFileSync(f,'utf8')));
  for(const r of rows){
    r.a??=applyScore(r.p.scorecard,r.p.currentDice,r.base);
    r.b??=applyScore(r.p.scorecard,r.p.currentDice,r.other);
  }
  assert.equal(rows.length,bands.length*kinds.length*(cfg.trainPerCell+cfg.testPerCell));
  console.log(JSON.stringify({cfg,census,...summarizeFits(rows),rows}));
}else{
  assert(process.argv[2]);
  const {rows,census}=collect();
  console.error(JSON.stringify({census,roots:rows.length}));
  const batches=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((res,rej)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[process.argv[2],rows.filter((_,i)=>i%cfg.workers===w)]});
    worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const measured=batches.flat().sort((a,b)=>a.index-b.index);
  assert.deepEqual(measured.map(r=>r.seed),rows.map(r=>r.seed));
  console.log(JSON.stringify({cfg,census,...summarizeFits(measured),rows:measured}));
}
}
