import assert from 'node:assert/strict';
import { CATEGORY_LABELS } from '../../src/logic/gameConstants.js';
import { evaluate } from './action-bellman.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream, summarize } from './paired-benchmark.mjs';
import { suffixScore } from './rollout-screen.mjs';

const max = (a,b) => a>b?a:b;
const optionalBest = xs => xs.length?xs.reduce(max):null;
const cmp = (a,b) => a===b?0:a>b?-1:1;
const exactInteger = n => {
  assert(typeof n==='bigint'||typeof n==='string'&&/^-?\d+$/.test(n));
  return BigInt(n);
};
const fraction = (n,d) => ({ numerator:String(n), denominator:String(d) });

function legal(position, bounds) {
  const x = bounds ?? evaluate({...position,lookahead:1});
  assert(x.actions.length,'no action report for a finished game');
  return x;
}
export function actionIdentity(a) {
  if(a.type==='REROLL')return {id:a.id,kind:'hold',held:a.held};
  return {id:a.id,kind:a.score?'score':'scratch',category:a.category,smallPoints:a.score,column:a.column};
}

// Certified values and bounds must cover exactly the current legal action set.
// The caller supplies authoritative research-engine values, never estimates.
export function mathematicalReport(position, result) {
  const r=result??legal(position);
  assert(['EXACT','SOLVED_INTEGER','BOUNDED','CERTIFIED'].includes(r.status));
  const l=legal(position);
  const items=Array.isArray(r.actions)?r.actions:
    Object.entries(r.actions).map(([id,lower])=>({id,lower}));
  const d=exactInteger(r.denominator); assert(d>0n);
  const values=new Map(items.map(a=>[a.id,a]));
  assert.equal(items.length,values.size);
  assert.deepEqual([...values.keys()].sort(),l.actions.map(a=>a.id).sort());
  const exact=['EXACT','SOLVED_INTEGER'].includes(r.status);
  const xs=l.actions.map(a=>{
    const v=values.get(a.id);
    const lo=exactInteger(v.lower), hi=exactInteger(exact?(v.upper??v.lower):v.upper);
    assert(lo<=hi&&(!exact||lo===hi));
    // These are full-game values; prohibit a wrong scale or an impossible interval.
    assert(lo*l.denominator>=a.lower*d && hi*l.denominator<=a.upper*d);
    return {...actionIdentity(a),lo,hi};
  }).sort((a,b)=>cmp(a.lo,b.lo)||cmp(a.hi,b.hi)||a.id.localeCompare(b.id));
  const rows=xs.map(a=>{
    const others=xs.filter(x=>a.id!==x.id);
    const lo=optionalBest(others.map(x=>x.lo)),hi=optionalBest(others.map(x=>x.hi));
    const gapLo=lo===null?0n:max(0n,lo-a.hi);
    const gapHi=hi===null?0n:max(0n,hi-a.lo);
    return { ...identityFromRow(a), proof:hi===null||a.lo>=hi?'optimal':gapLo>0n?'suboptimal':'unresolved',
      unique:hi===null||a.lo>hi,
      finalBP:[fraction(a.lo,d),fraction(a.hi,d)],
      gapToBestBP:[fraction(gapLo,d),fraction(gapHi,d)] };
  });
  return { objective:'expected-final-big-points', method:exact?'exact':'bounded',
    certifiedBest:rows.filter(r=>r.proof==='optimal').map(r=>r.id),rows };
}

function identityFromRow({lo,hi,...data}) { return data; }

// Deterministic research rollout. Every forced action receives the same
// dice streams and the same V1 continuation. No estimated value is passed off
// as an exact or proved bound on globally optimal play.
export function estimatedReport(position,{samples=256,seed=280000000}={}) {
  return estimatedReports(position,{budgets:[samples],seed})[0];
}

// Nested budgets share the exact same prefix of paths, without replaying it.
export function estimatedReports(position,{budgets,seed=280000000}) {
  assert(Array.isArray(budgets)&&budgets.length>0&&budgets.every((n,i)=>
    Number.isSafeInteger(n)&&n>=2&&n<=4096&&(!i||n>budgets[i-1])));
  const largest=budgets.at(-1);
  assert(Number.isSafeInteger(seed)&&seed>=0&&seed+largest<=2**32);
  const l=legal(position), {guide}=cachedV1Guide();
  const streams=Array.from({length:largest},(_,i)=>fairRollStream(seed+i));
  const outcomes=l.actions.map(a=>({
    ...actionIdentity(a), paths:streams.map(stream=>suffixScore(position,a,stream,guide)),
  }));
  return budgets.map(samples=>{
    const scored=outcomes.map(({paths,...a})=>{
      const values=paths.slice(0,samples);
      return {...a, values, sum:values.reduce((s,n)=>s+n,0), totals:summarize(values)};
    }).sort((a,b)=>cmp(a.sum,b.sum)||a.id.localeCompare(b.id));
    const lead=scored[0];
    const rows=scored.map(({values,sum,totals,...a})=>({
      ...a, finalBP:totals.mean, marginal95:totals.approx95,
      gapToLeadingEstimateBP:(lead.sum-sum)/samples,
      // Paired descriptive uncertainty around a data-selected leader is not
      // a simultaneous significance test or an optimality certificate.
      gapPairedNominal95:summarize(lead.values.map((n,i)=>n-values[i])).approx95,
    }));
    return { objective:'expected-final-big-points',method:'estimated',continuation:'v1',
      samples,seed, leadingEstimateIds:scored.filter(x=>x.sum===lead.sum).map(x=>x.id),
      certifiedBest:[],rows };
  });
}

function decimal({numerator,denominator}, direction='nearest') {
  const n=BigInt(numerator),d=BigInt(denominator);
  const magnitude=n<0n?-n:n;
  const shifted=100n*magnitude;
  let q=shifted/d;
  if(shifted%d && (direction==='nearest'?2n*(shifted%d)>=d:
      direction==='up'?n>0n:n<0n))q++;
  return (n<0n&&q?'-':'')+(q/100n)+','+String(q%100n).padStart(2,'0');
}
function displayRange([a,b], method, gap=false) {
  const lo=BigInt(a.numerator)*BigInt(b.denominator),hi=BigInt(b.numerator)*BigInt(a.denominator);
  if(lo===hi){
    if(gap && BigInt(a.numerator)>0n && 100n*BigInt(a.numerator)<BigInt(a.denominator))return '<0,01';
    return decimal(a);
  }
  assert.equal(method,'bounded');
  return decimal(a,'down')+' til '+decimal(b,'up');
}
export function signedExactDelta(value) {
  const n=exactInteger(value.numerator), d=exactInteger(value.denominator);
  assert(d>0n);
  if(!n)return '0,00';
  const sign=n>0n?'+':'−';
  const magnitude=n>0n?n:-n;
  if(100n*magnitude<d)return sign+'<0,01';
  return sign+decimal(fraction(magnitude,d));
}
const da=new Intl.NumberFormat('da-DK',{minimumFractionDigits:2,maximumFractionDigits:2});
export function actionLabelDanish(a) {
  if(a.kind==='hold')return a.held.length?'Behold '+a.held.join(', '):'Kast alle terninger igen';
  if(a.kind==='scratch')return 'Streg '+CATEGORY_LABELS[a.category];
  return a.smallPoints+' i '+CATEGORY_LABELS[a.category];
}
export function renderDanish(report) {
  const method=report.method;
  const compareV1=method==='exact' && typeof report.v1ActionId==='string';
  const fallbackLabel=report.boundaryFallback
    ? ' Otte slutture overskred beregningsloftet, så alle valg er beregnet på samme grundlag med syv.' : '';
  const continuationLabel=report.continuation==='v1-exact-ending'
    ? 'Estimat med v1 frem til de sidste '+report.exactTailTurns+' ture, som beregnes eksakt.'+fallbackLabel
    : 'Estimat med v1 efter valget.';
  const header={
    exact:'Eksakt beregnet med optimalt spil efter valget.',
    bounded:'Matematiske grænser, ikke et estimat. Intervaller kan overlappe.',
    estimated:continuationLabel+' Intervallerne viser stikprøveusikkerhed, ikke usikkerhed om strategien.',
  }[method];
  assert(header);
  const extra=compareV1?' Big Points sammenlignes med v1’s valg nu; derefter beregnes alle valg med samme optimale fortsættelse.':'';
  const out=['## Forventede Big Points ved spillets afslutning','',header+extra,'',
    '| Valg | Forventede Big Points | '+(method==='estimated'?'Big Points bag højeste estimat':'Big Points bag bedste valg')+' |'+(compareV1?' Forskel fra v1 |':''),'| --- | ---: | ---: |'+(compareV1?' ---: |':'')];
  for(const a of report.rows){
    let name=actionLabelDanish(a);
    if(compareV1&&a.id===report.v1ActionId)name+=' (v1’s valg)';
    if(a.proof==='optimal')name+=' (optimalt)';
    const expected=method==='estimated'?
      da.format(a.finalBP)+(a.marginal95?' ('+a.marginal95.map(v=>da.format(v)).join(' til ')+')':''):
      displayRange(a.finalBP,method);
    const delta=method==='estimated'?
      (a.gapToLeadingEstimateBP>0&&a.gapToLeadingEstimateBP<0.01?'<0,01':da.format(a.gapToLeadingEstimateBP)):
      displayRange(a.gapToBestBP,method,true);
    out.push('| '+name+' | '+expected+' | '+delta+' |'+(compareV1?' '+signedExactDelta(a.deltaVsV1BP)+' |':''));
  }
  return out.join('\n')+'\n';
}
