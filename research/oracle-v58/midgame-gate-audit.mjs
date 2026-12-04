import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { pairedRollouts, actionId } from './rollout-screen.mjs';
import { summarize } from './paired-benchmark.mjs';

export const LENGTH = 512;
export const SEED_BASE = 14900000;
export const THRESHOLD = 0.1;
export const Z_FAMILY = 3; // approximate normal multiplier, conservative at 14 tests

export function asScore(id) {
  const match=/^score:(fours|fives|sixes|straight|fullHouse|choice|balut):([1-9][0-9]?)$/.exec(id);
  assert(match,'expected frozen positive scoring action');
  return {type:'SCORE_NOW',category:match[1],score:Number(match[2])};
}

export function pairedStats(deltas) {
  assert(deltas.length>=2&&deltas.every(Number.isInteger));
  const stats=summarize(deltas);
  const half=stats.approx95?(stats.approx95[1]-stats.approx95[0])/2:null;
  // A degenerate sample is intentionally inconclusive rather than proof.
  const familyInterval = half === null ? null : [
    stats.mean-Z_FAMILY*half/1.96, stats.mean+Z_FAMILY*half/1.96,
  ];
  const verdict=!familyInterval ? 'UNRESOLVED' :
    familyInterval[0]>THRESHOLD ? 'POSITIVE' :
    familyInterval[1]<-THRESHOLD ? 'NEGATIVE' : 'UNRESOLVED';
  return {...stats,familyInterval,verdict,
    wins:deltas.filter(v=>v>0).length,ties:deltas.filter(v=>v===0).length,losses:deltas.filter(v=>v<0).length};
}

export function audit(frozen, sample) {
  const trials=frozen.pairs.filter(p=>p.diagnostic.screened);
  return trials.map((p,i)=>{
    const prior=p.diagnostic.screened, position=prior.position;
    assert.equal(actionId(fastV1Guide(position)),prior.baseline);
    const seedBase=SEED_BASE+i*1024;
    assert(seedBase>prior.screenSeed+512);
    const deltas=sample(position,asScore(prior.baseline),asScore(prior.nominee),seedBase);
    assert.equal(deltas.length,LENGTH);
    const old=prior.screen;
    const previous=old.confirmed ? (p.changed?'ACCEPTED':'CONFIRM_REJECT') : 'WITHDRAWN';
    const row={ gameSeed:p.seed, turnsRemaining:position.turnsRemaining, rollsRemaining:position.rollsRemaining,
      baseline:prior.baseline,challenger:prior.nominee,previous,
      priorScreenMean:old.screening[0].mean,priorConfirmationMean:old.confirmed?.mean??null,
      seedBase, stats:pairedStats(deltas), first128:pairedStats(deltas.slice(0,128)), deltas };
    if(process.env.ORACLE_PROGRESS) console.error('audit',row.gameSeed,previous,row.stats.mean,row.stats.verdict);
    return row;
  });
}
export function breakDown(rows) {
  const answers={};
  for(const name of ['ACCEPTED','CONFIRM_REJECT','WITHDRAWN']) {
    const group=rows.filter(x=>x.previous===name);
    answers[name]={roots:group.length,positive:group.filter(x=>x.stats.verdict==='POSITIVE').length,
      negative:group.filter(x=>x.stats.verdict==='NEGATIVE').length,
      unresolved:group.filter(x=>x.stats.verdict==='UNRESOLVED').length,
      meanReplicated:group.length?group.reduce((sum,row)=>sum+row.stats.mean,0)/group.length:null};
  }
  return answers;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const frozen=JSON.parse(readFileSync(new URL('./midgame-score-paired-results.json',import.meta.url)));
  const started=performance.now();
  const rows=audit(frozen,(p,a,b,seed)=>pairedRollouts(p,a,b,LENGTH,seed,fastV1Guide).pairs.map(({delta})=>delta));
  console.log(JSON.stringify({nPerRoot:LENGTH,seedBase:SEED_BASE,threshold:THRESHOLD,zFamily:Z_FAMILY,
    summary:breakDown(rows),rows,elapsedMs:Math.round(performance.now()-started)},null,2));
}
