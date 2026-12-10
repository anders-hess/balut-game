import assert from 'node:assert/strict';
import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {calculateScore} from '../../src/logic/scoring.js';
import {DIST} from '../../src/logic/oracle/probabilities.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll} from './paired-benchmark.mjs';
import {applyScore} from './rollout-screen.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const hits=Object.fromEntries(['straight','fullHouse'].map(c=>[c,
  DIST[5].reduce((s,r)=>s+(calculateScore(c,r.values)?Math.round(7776*r.prob):0),0)/7776]));
assert.equal(hits.straight,240/7776);
assert.equal(hits.fullHouse,300/7776);
// Future Choice turn: keep each 5 or 6 on rolls one and two.
const die=Array.from({length:6},(_,i)=>i<4?4/54:19/54);
function convolve(a,b) {
  const out=Array(a.length+b.length-1).fill(0);
  a.forEach((p,i)=>b.forEach((q,j)=>out[i+j]+=p*q));
  return out;
}
const choiceSums=[[1]];
for(let n=1;n<=20;n++) choiceSums.push(convolve(choiceSums.at(-1),[0,...die]));
const meanChoice=5*die.reduce((s,p,i)=>s+p*(i+1),0);
function chance100(total,slots) {
  return choiceSums[slots*5].slice(Math.max(0,100-total)).reduce((a,b)=>a+b,0);
}
function assess(card,dice,base,t) {
  const cat=base.category;
  if(!(cat in hits)||calculateScore(cat,dice)||card[cat].includes(0)) return null;
  const need=card[cat].filter(x=>x===null).length;
  const slots=card.choice.filter(x=>x===null).length;
  if(need<1||need>2||slots<=need) return null;
  const p=hits[cat], n=t-1;
  const finish=1-(1-p)**n-(need===2?n*p*(1-p)**(n-1):0);
  const points=calculateScore('choice',dice);
  const total=card.choice.reduce((a,b)=>a+(b??0),0);
  const cost=2*(chance100(total,slots)-chance100(total+points,slots-1))+(meanChoice-points)/50;
  return {need,points,switchModel:BIG_POINT_RULES[cat].points*finish>cost};
}
const windows={opening:[22,24],midgame:[15,18]};
const variants=Object.keys(windows).flatMap(phase=>[1,2].flatMap(need=>
  ['model','always'].map(rule=>({phase,need,rule,id:[phase,need,rule].join('/')}))));
function play(stream,guide,variant,funnel) {
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const events=[];let switches=0;
  for(let t=28;t>4;t--) {
    const rolls=stream[28-t]; let dice=rolls[0];
    for(let j=0;j<3;j++) {
      const base=guide({scorecard:card,currentDice:dice,turnsRemaining:t,rollsRemaining:2-j});
      if(base.type==='SCORE_NOW') {
        let choice=base;
        for(const [phase,[lo,hi]] of Object.entries(windows)) {
          if(t<lo||t>hi||(variant&&phase!==variant.phase)) continue;
          if(funnel) {
            const f=funnel[phase]; f.stops++;
            const c=base.category;
            if(c in hits && !calculateScore(c,dice)) {
              f.scratches++;
              if(!card[c].includes(0)) {
                const k=card[c].filter(x=>x===null).length;
                f.firstByOpen[k-1]++;
              }
            }
            for(const protectedCat of Object.keys(hits)) {
              const slots=card[protectedCat].filter(x=>x===null).length;
              const choiceSlots=card.choice.filter(x=>x===null).length;
              if(slots>=1 && slots<=2 && choiceSlots>slots && !card[protectedCat].includes(0))
                f.boardOpportunities[slots-1]++;
            }
          }
          const a=assess(card,dice,base,t);
          if(!a||(variant&&a.need!==variant.need)) continue;
          events.push({phase,...a});
          if(variant&&(variant.rule==='always'||a.switchModel)) {
            choice={type:'SCORE_NOW',category:'choice',score:a.points};switches++;
          }
        }
        card=applyScore(card,dice,choice);break;
      }
      assert(j<2);
      dice=applyReroll(dice,base.held,rolls[j+1]);
    }
  }
  return {card,events,switches};
}
function suite(first,games) {
  const funnel=Object.fromEntries(Object.keys(windows).map(p=>[p,{stops:0,scratches:0,firstByOpen:[0,0,0,0],boardOpportunities:[0,0]}]));
  const rows=Object.fromEntries(variants.map(v=>[v.id,[]]));
  for(let offset=0;offset<games;offset+=64) {
    const cards=[],indices=new Map(),batch=[];
    function index(card) {
      const k=JSON.stringify(card);
      if(!indices.has(k)){indices.set(k,cards.length);cards.push(card);}
      return indices.get(k);
    }
    for(let i=offset;i<offset+64;i++) {
      const {guide}=cachedV1Guide(128),stream=fairRollStream(first+i);
      const v1=play(stream,guide,null,funnel), b=index(v1.card);
      for(const v of variants) {
        const triggers=v1.events.filter(e=>e.phase===v.phase&&e.need===v.need);
        const active=triggers.some(e=>v.rule==='always'||e.switchModel);
        const candidate=active?play(stream,guide,v):null;
        batch.push({id:v.id,b,c:candidate?index(candidate.card):b,
          triggers:triggers.length,sw:candidate?.switches??0});
      }
    }
    const q=boundaryBatchValues(process.argv[2],cards,4);
    for(const r of batch) rows[r.id].push({...r,gap:Number(q.numerators[r.c]-q.numerators[r.b])/Number(q.denominator)});
  }
  return {first,games,funnel,variants:Object.fromEntries(Object.entries(rows).map(([id,rs])=>{
    const x=rs.map(r=>r.gap),mean=x.reduce((a,b)=>a+b,0)/games;
    const se=Math.sqrt(x.reduce((s,v)=>s+(v-mean)**2,0)/((games-1)*games));
    return [id,{v1Events:rs.reduce((s,r)=>s+r.triggers,0),v1Games:rs.filter(r=>r.triggers).length,
      switches:rs.reduce((s,r)=>s+r.sw,0),changedGames:rs.filter(r=>r.sw).length,
      wins:x.filter(d=>d>0).length,losses:x.filter(d=>d<0).length,min:Math.min(...x),mean,
      adjusted95:se?[mean-2.498*se,mean+2.498*se]:null}];
  }))};
}
const card={straight:[15,20,15,null],choice:[null,null,null,null]};
assert.equal(assess(card,[1,2,3,4,6],{category:'straight'},18).need,1);
assert.equal(assess({...card,straight:[0,20,15,null]},[1,2,3,4,6],{category:'straight'},18),null);
assert.equal(assess(card,[1,2,3,4,5],{category:'straight'},18),null);
assert(assess(card,[6,6,6,6,6],{category:'straight'},18).switchModel);
const two={fullHouse:[20,20,null,null],choice:[25,null,null,null]};
assert.equal(assess(two,[1,1,1,1,1],{category:'fullHouse'},15).switchModel,false);
assert.equal(assess({...two,choice:[25,25,null,null]},[1,1,1,1,1],{category:'fullHouse'},15),null);
console.log(JSON.stringify({hits,meanChoice,dev:suite(3860000000,256),holdout:suite(3861000000,2048)},null,2));
