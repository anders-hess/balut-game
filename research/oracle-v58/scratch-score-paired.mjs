import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { addTable, makeDeepSolver } from './deep-paired-benchmark.mjs';
import { realizedDecomposition } from './extended-paired-benchmark.mjs';
import { fairRollStream, play, summarize } from './paired-benchmark.mjs';
import { actionId } from './rollout-screen.mjs';
import { scratch } from './scratch-audit.mjs';
import { chooseScratchSwitch } from './scratch-score-holdout.mjs';

export const DESIGN = Object.freeze({ games: 48, seedBase: 650000, stateCap: 100000, timeoutMs: 12000 });
export function makeFrozenScratchPolicy() {
  const tests = [];
  let eligible = 0;
  const choose = (position, baseline) => {
    if (!scratch(baseline) || position.rollsRemaining !== 0 ||
      position.turnsRemaining < 8 || position.turnsRemaining > 10) return null;
    eligible++;
    const out = evaluateFeasibleSchedule({ ...position, adaptiveTurns: 2 });
    const gate = chooseScratchSwitch(position, baseline, out.actions);
    if (!gate) return null;
    const id = actionId(baseline), nominee = gate.nominations.positive;
    tests.push({ turnsRemaining: position.turnsRemaining, baseline: id, nominee, switched: gate.wouldSwitch });
    return gate.wouldSwitch ? out.actions.find(a=>a.id===nominee) : null;
  };
  return { choose, diagnostic: () => ({ eligible, tests }) };
}

const timeline = game => game.trace.flatMap((rolls,t) => rolls.map(({id,dice}) => [t,id,dice]));
const countBudgetFailures = game => Object.values(game.deepRoutes)
  .reduce((n,r) => n+r.stateLimit+r.timeout+r.skipped,0);
function compare(pairs,a,b) {
  if (!pairs.length) return null;
  const delta = pairs.map(p => p.scores[a]-p.scores[b]);
  return { ...summarize(delta), wins:delta.filter(x=>x>0).length,
    ties:delta.filter(x=>x===0).length, losses:delta.filter(x=>x<0).length };
}

export function pairedScratch(commonSolver, run = DESIGN) {
  return pairedPreTailGate(commonSolver,run,makeFrozenScratchPolicy,{scratchToPositive:true});
}

export function pairedPreTailGate(commonSolver,{ games,seedBase },makePolicy,playOptions) {
  assert(Number.isInteger(games) && games >= 1 && games <= 100);
  assert(Number.isInteger(seedBase) && seedBase >= 650000 && seedBase+games<1000000);
  const started=performance.now(), pairs=[];
  const phaseMetrics={v1:{},tail7:{},gate:{}}, deepRoutes={tail7:{},gate:{}};
  for(let i=0;i<games;i++) {
    const seed=seedBase+i, stream=fairRollStream(seed), cache=new Map();
    const common=p=>{
      const key=JSON.stringify([p.scorecard,p.currentDice,p.rollsRemaining]);
      if(cache.has(key)) return cache.get(key);
      const value=commonSolver(p);
      if(value.status==='EXACT') cache.set(key,value);
      return value;
    };
    const v1=play(stream,'v1');
    const tail7=play(stream,'exact-tail',v1.trace,7,common);
    const policy=makePolicy();
    const gate=play(stream,'exact-tail',v1.trace,7,common,undefined,policy.choose,playOptions);
    const diagnostic=policy.diagnostic(), switches=diagnostic.tests.filter(x=>x.switched);
    const jointFailures=countBudgetFailures(tail7)+countBudgetFailures(gate);
    const a=timeline(tail7), b=timeline(gate);
    if (!switches.length && !jointFailures) assert.deepEqual(a,b);
    if (switches.length) {
      const first=switches[0], turn=28-first.turnsRemaining;
      const divergence=a.findIndex(([t,id],j)=>t!==b[j]?.[0]||id!==b[j]?.[1]);
      assert(divergence>=0);
      assert.deepEqual(a.slice(0,divergence),b.slice(0,divergence));
      assert.deepEqual(a[divergence],[turn,first.baseline,b[divergence][2]]);
      assert.equal(b[divergence][1],first.nominee);
    }
    const scores={}, byCategory={};
    for (const [k,g] of Object.entries({v1,tail7,gate})) {
      scores[k]=g.totalBig;
      byCategory[k]=realizedDecomposition(g);
      addTable(phaseMetrics[k],g.phases);
      if(k!=='v1') addTable(deepRoutes[k],g.deepRoutes);
    }
    pairs.push({seed,scores,byCategory,diagnostic,jointFailures});
    if(process.env.ORACLE_PROGRESS) console.error(seed,scores,switches.length,jointFailures);
  }
  return summarizeScratch({games,seedBase,pairs,phaseMetrics,deepRoutes,elapsedMs:Math.round(performance.now()-started)});
}

function summarizeScratch({games,seedBase,pairs,phaseMetrics,deepRoutes,elapsedMs}) {
  const triggered=pairs.filter(r=>r.diagnostic.tests.some(x=>x.switched));
  return {games,seedBase,pairs,phaseMetrics,deepRoutes,triggeredGames:triggered.length,
    comparisons:{gate_vs_tail7:compare(pairs,'gate','tail7'),gate_vs_v1:compare(pairs,'gate','v1'),
      tail7_vs_v1:compare(pairs,'tail7','v1'),triggered_only:compare(triggered,'gate','tail7')},
    elapsedMs};
}

export function mergeScratchBatches(batches, elapsedMs, design=DESIGN) {
  const phaseMetrics={v1:{},tail7:{},gate:{}}, deepRoutes={tail7:{},gate:{}};
  const pairs=batches.flatMap(b=>b.pairs).sort((a,b)=>a.seed-b.seed);
  assert.deepEqual(pairs.map(r=>r.seed),Array.from({length:design.games},(_,i)=>design.seedBase+i));
  for (const batch of batches) {
    for (const k of Object.keys(phaseMetrics)) addTable(phaseMetrics[k],batch.phaseMetrics[k]);
    for (const k of Object.keys(deepRoutes)) addTable(deepRoutes[k],batch.deepRoutes[k]);
  }
  return summarizeScratch({games:design.games,seedBase:design.seedBase,pairs,phaseMetrics,deepRoutes,elapsedMs});
}

if (process.argv[1]===fileURLToPath(import.meta.url)) {
  const [mode,param,count] = process.argv.slice(2);
  assert(mode);
  if (mode==='--merge') {
    const batches=process.argv.slice(4).map(file=>JSON.parse(readFileSync(file)));
    console.log(JSON.stringify({design:DESIGN,...mergeScratchBatches(batches,Number(param))},null,2));
  } else {
    const {stateCap,timeoutMs}=DESIGN;
    const run=param===undefined ? DESIGN : {seedBase:Number(param),games:Number(count)};
    const result=pairedScratch(makeDeepSolver(mode,stateCap,timeoutMs),run);
    console.log(JSON.stringify({design:DESIGN,...result},null,2));
  }
}
