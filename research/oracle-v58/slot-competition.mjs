import assert from 'node:assert/strict';
import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {calculateScore} from '../../src/logic/scoring.js';

const faces=[1,2,3,4,5,6];
const standard=[16,20,24,1,1,25,1];
const D=6**5;
// Ordered natural rolls. In this proxy many turns miss both targets.
const masks=Array(1<<CATEGORIES.length).fill(0);
for(const a of faces)for(const b of faces)for(const c of faces)for(const d of faces)for(const e of faces){
  const dice=[a,b,c,d,e];let mask=0;
  CATEGORIES.forEach((cat,i)=>{if((calculateScore(cat,dice)??0)>=standard[i])mask|=1<<i;});
  masks[mask]++;
}
assert.equal(masks.reduce((s,n)=>s+n,0),D);

export function pairOdds(i,j){
  assert(i<j);
  const a=1<<i,b=1<<j,count=[0,0,0,0];
  masks.forEach((n,m)=>{count[Number(Boolean(a&m))+2*Number(Boolean(b&m))]+=n;});
  return count;
}

// Two-category allocation, not two independent binomials. At most one
// category can consume a roll. The reusable case is the identical rolls
// with that constraint removed. Both are offline quota-event probabilities.
export function quotaOdds(n,a,b,counts){
  assert(n>=0&&a>=1&&b>=1&&counts.reduce((s,x)=>s+x,0)===D);
  let p=new Map([[0,1]]);
  const side=b+1,width=(a+1)*side;
  for(let turn=0;turn<n;turn++){
    const q=new Map();
    for(const [k,v] of p){
      const x=Math.floor(k/side)%(a+1),y=k%side,z=Math.floor(k/width);
      for(let m=0;m<4;m++)if(counts[m]){
        const i=Math.min(a,x+Number(m===1)),j=Math.min(b,y+Number(m===2)),l=Math.min(a+b,z+Number(m===3));
        const key=l*width+i*side+j;
        q.set(key,(q.get(key)??0)+v*counts[m]/D);
      }
    }
    p=q;
  }
  let usable=0,reusable=0;
  for(const [k,v] of p){
    const x=Math.floor(k/side)%(a+1),y=k%side,z=Math.floor(k/width);
    if(Math.max(0,a-x)+Math.max(0,b-y)<=z)usable+=v;
    if(x+z>=a&&y+z>=b)reusable+=v;
  }
  return {usable,reusable,cost:reusable-usable};
}
const pairs=[];
for(let i=0;i<7;i++)for(let j=i+1;j<7;j++)pairs.push([i,j,pairOdds(i,j)]);
const cache=new Map();
function demands(cat,entries,i){
  const rule=BIG_POINT_RULES[cat], n=entries.filter(x=>x===null).length;
  if(n===0)return 0;
  if(rule.type==='filled')return entries.includes(0)?0:n;
  if(rule.type==='perBalut')return 1;
  const need=rule.threshold-entries.reduce((s,v)=>s+(v??0),0);
  if(need<=0||need>n*[20,25,30,0,0,30,0][i])return 0;
  return Math.min(n,Math.ceil(need/standard[i]));
}
export function competition(card){
  const q=CATEGORIES.map((cat,i)=>demands(cat,card[cat],i));
  const n=CATEGORIES.reduce((s,c)=>s+card[c].filter(x=>x===null).length,0);
  return pairs.map(([i,j,odds])=>{
    if(!q[i]||!q[j]||!odds[3])return 0;
    const k=[n,i,q[i],j,q[j]].join(':');
    if(!cache.has(k))cache.set(k,Math.max(0,quotaOdds(n,q[i],q[j],odds).cost));
    return cache.get(k);
  });
}

export function selfTest(){
  const both=[0,0,0,D];
  assert.deepEqual(quotaOdds(1,1,1,both),{usable:0,reusable:1,cost:1});
  assert.deepEqual(quotaOdds(2,1,1,both),{usable:1,reusable:1,cost:0});
  assert.deepEqual(quotaOdds(3,2,2,both),{usable:0,reusable:1,cost:1});
  const rare=[D/2,0,0,D/2];const q=quotaOdds(2,1,1,rare);
  assert.equal(q.usable,.25);assert.equal(q.reusable,.75);assert.equal(q.cost,.5);
  assert.equal(quotaOdds(5,1,1,[D/2,D/4,D/4,0]).cost,0);
  // Independent brute force of both roll sequences and all legal assignments.
  const uniform=[D/4,D/4,D/4,D/4];
  for(let n=1;n<=4;n++)for(const a of [1,2])for(const b of [1,2]){
    let legal=0,reuse=0;
    for(let seq=0;seq<4**n;seq++){
      const masks=Array.from({length:n},(_,i)=>Math.floor(seq/4**i)%4);
      const possible=(i,x,y)=>x>=a&&y>=b||i<n&&(
        possible(i+1,x,y)||Boolean(masks[i]&1)&&possible(i+1,x+1,y)||
        Boolean(masks[i]&2)&&possible(i+1,x,y+1));
      legal+=Number(possible(0,0,0));
      reuse+=Number(masks.filter(x=>x&1).length>=a&&masks.filter(x=>x&2).length>=b);
    }
    assert.deepEqual(quotaOdds(n,a,b,uniform),{
      usable:legal/4**n,reusable:reuse/4**n,cost:(reuse-legal)/4**n,
    });
  }
  // Straight and Full House never share an ordered natural roll.
  assert.deepEqual(pairOdds(3,4),[7236,240,300,0]);
  const card=Object.fromEntries(CATEGORIES.map(c=>[c,[null,null,null,null]]));
  assert(competition(card).some(x=>x>0));
  const copy={...card,choice:[25,null,null,null]};
  assert.notDeepEqual(competition(card),competition(copy));
  console.log('PASS: identical-roll competition, multiplicities and scorecard sensitivity');
}
