import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {fairRollStream,summarize} from './paired-benchmark.mjs';
import {applyScore} from './rollout-screen.mjs';
import {stop,options,panel} from './causal-score-panels.mjs';
import {pooledPick} from './pooled-score-pick.mjs';

const D=7776n**12n, first=3960000000,n=384, propose=4070000000, confirm=4080000000;
assert(first+n<propose && propose+n*64<confirm && confirm+n*192<2**32);
const cli=process.argv.slice(2);
if(cli[0]==='summary'){
  const rows=cli.slice(1).map(p=>JSON.parse(readFileSync(p))).flat().sort((a,b)=>a.seed-b.seed);
  assert.equal(rows.length,n);
  rows.forEach((r,i)=>{
    assert.equal(r.seed,first+i);
    assert.deepEqual(r.values.map(v=>Number(BigInt(v)-BigInt(r.values[0]))/Number(D)),r.delta);
  });
  const stat=f=>{
    const v=rows.map(f);
    return {better:v.filter(x=>x>0).length,worse:v.filter(x=>x<0).length,
      equal:v.filter(x=>x===0).length,lossAtLeast2:v.filter(x=>x<=-2).length,...summarize(v)};
  };
  console.log(JSON.stringify({first,n,propose,confirm,trajectorySha256:createHash('sha256').update(JSON.stringify(rows)).digest('hex'),
    smokeSha256:createHash('sha256').update(JSON.stringify(rows.slice(0,4))).digest('hex'),
    poolVsV1:stat(r=>r.delta[1]),recheckVsV1:stat(r=>r.delta[2]),
    recheckVsPool:stat(r=>Number(BigInt(r.values[2])-BigInt(r.values[1]))/Number(D)),
    gamesChanged: [1,2].map(j=>rows.filter(r=>r.arms[j].changes>0).length),
    rechecks:rows.reduce((s,r)=>s+r.arms[2].rechecks,0),
    vetoes:rows.reduce((s,r)=>s+r.arms[2].vetoes,0)},null,2));
} else {
  const [binary,loArg,hiArg]=cli, lo=Number(loArg??0),hi=Number(hiArg??n);
  assert(Number.isInteger(lo)&&Number.isInteger(hi)&&0<=lo&&lo<hi&&hi<=n);
  const rows=[];
  for(let i=lo;i<hi;i++){
    const seed=first+i,stream=fairRollStream(seed),{guide}=cachedV1Guide(256),cache=new Map();
    function play(mode) {
      let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
      let changes=0,rechecks=0,vetoes=0;
      for(let t=28;t>=5;t--){
        const {dice,a}=stop(card,t,stream[28-t],guide);
        let action=a;
        if(mode&&t>=15&&t<=18&&a.smallPoints>0) {
          const pos=options(card,dice).filter(x=>x.score>0);
          if(pos.length>1){
            const key=JSON.stringify([t,card,dice]), scenario=propose+i*64+(18-t)*16;
            if(!cache.has(key)){
              const base=pos.findIndex(x=>x.category===a.category);
              assert(base>=0);
              const cards=pos.map(x=>applyScore(card,dice,x));
              const q=panel(binary,{t,cards},scenario,16,guide).sums.map(x=>x.strong);
              const j=q.reduce((best,v,k)=>v>q[best]?k:best,base), margin=q[j]-q[base];
              const pick=j!==base&&4n*margin>=16n*D?j:base;
              if(i===0&&mode===1)assert.deepEqual(pick===base?a:pos[pick],pooledPick(binary,pos,a,card,dice,t,scenario,guide));
              cache.set(key,{pick,base,margin,cards});
            }
            const {pick,base,margin,cards}=cache.get(key);
            if(pick!==base) {
              action=pos[pick];
              if(mode===2&&5n*margin<=48n*D) {
                rechecks++;
                const seed2=confirm+i*192+(18-t)*48;
                const {sums}=panel(binary,{t,cards:[cards[base],cards[pick]]},seed2,48,guide);
                if(4n*(sums[1].strong-sums[0].strong)<48n*D){action=a;vetoes++;}
              }
            }
          }
        }
        if(action!==a)changes++;
        card=applyScore(card,dice,action);
      }
      return {card,changes,rechecks,vetoes};
    }
    const playArms=[0,1,2].map(play), q=boundaryBatchValues(binary,playArms.map(x=>x.card),4);
    assert.equal(q.denominator,D);
    for(let j=1;j<=2;j++) if(!playArms[j].changes) assert.equal(q.numerators[j],q.numerators[0]);
    if(!playArms[2].vetoes) assert.equal(q.numerators[1],q.numerators[2]);
    rows.push({seed,values:q.numerators.map(String),delta:q.numerators.map(v=>Number(v-q.numerators[0])/Number(D)),
      arms:playArms.map(({card,...measure})=>measure)});
  }
  console.log(JSON.stringify(rows));
}
