import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import test from 'node:test';
import {setTimeout as delay} from 'node:timers/promises';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {reachFirstRoll} from './eight-turn-expectation.mjs';
import {nativeImpactVsV1} from './exact-impact-vs-v1.mjs';
import {makePreparedController} from './prepared-cap-controller.mjs';

const {guide}=cachedV1Guide();
const binary=process.env.ORACLE_NATIVE_PREP;
const board=(i=0,n=9)=>reachFirstRoll(4259571000+i,guide,n,true);
function fake(){
  const worker=new EventEmitter(),sent=[];
  worker.postMessage=m=>sent.push(m);worker.terminate=()=>Promise.resolve();
  return {c:makePreparedController(null,{startWorker:()=>worker}),worker,sent};
}
function unavailable(r,reason){
  assert.equal(r.method,'unavailable');assert.equal(r.reason,reason);
  assert.equal(r.recommendedId,r.v1ActionId);assert(!('rows' in r));
}
async function waitReady(c){
  const end=performance.now()+24000;
  while(['QUEUED','PREPARATION_PENDING'].includes(c.state())&&performance.now()<end)await delay(20);
  assert(!['QUEUED','PREPARATION_PENDING'].includes(c.state()),'preparation did not finish in time');
}
test('coalesces queued boards and rejects stale exact jobs',async t=>{
  const {c,worker,sent}=fake();t.after(()=>c.close());
  const a=board(0),b=board(1),d=board(2);
  c.prepare(a.scorecard);c.prepare(b.scorecard);c.prepare(d.scorecard);
  assert.equal(sent.length,1);
  unavailable(await c.advise(d),'PREPARATION_PENDING');
  worker.emit('message',{type:'prepared',id:sent[0].id,status:'SOLVED_INTEGER'});
  assert.equal(sent.length,2);assert.deepEqual(sent[1].scorecard,d.scorecard);
  unavailable(await c.advise(a),'STALE_PREPARATION');
  unavailable(await c.advise(d),'PREPARATION_PENDING');
  worker.emit('message',{type:'prepared',id:sent[1].id,status:'STATE_LIMIT'});
  unavailable(await c.advise(d),'STATE_LIMIT');
});
test('late response and superseded roll never surface old numbers',async t=>{
  const {c,worker,sent}=fake();t.after(()=>c.close());
  const p=board(),q={...p,rollsRemaining:1,currentDice:[1,2,3,4,5]};
  c.prepare(p.scorecard);
  const id=sent[0].id;
  worker.emit('message',{type:'prepared',id,status:'SOLVED_INTEGER'});
  const first=c.advise(p,2000),prior=sent.at(-1),second=c.advise(q,100);
  assert.equal(sent.at(-1).id,prior.id);
  assert.deepEqual(await first,{method:'ignored',reason:'SUPERSEDED_REQUEST'});
  worker.emit('message',{type:'advice',id:prior.id,board:id,value:{method:'exact',rows:[]}});
  const latest=sent.at(-1);assert.notEqual(latest.id,prior.id);
  unavailable(await second,'PREPARATION_PENDING');
  worker.emit('message',{type:'advice',id:latest.id,board:id,value:{method:'exact',rows:[]}});
  const another=c.advise(q,2000),current=sent.at(-1);
  worker.emit('message',{type:'advice',id:current.id,board:id,value:{method:'exact',rows:[2]}});
  assert.deepEqual(await another,{method:'exact',rows:[2]});
});
test('closing drains one active preparation without starting the queued board',async()=>{
  const {c,worker,sent}=fake();
  const a=board(),b=board(1);
  c.prepare(a.scorecard);c.prepare(b.scorecard);
  const closed=c.close();assert.equal(sent.length,1);
  worker.emit('message',{type:'prepared',id:sent[0].id,status:'STATE_LIMIT'});
  await closed;assert.equal(sent.length,1);
});
test('worker failure alerts the caller without returning numeric advice',async t=>{
  const {c,worker,sent}=fake();t.after(()=>c.close());
  const p=board();
  c.prepare(p.scorecard);worker.emit('message',{type:'prepared',id:sent[0].id,status:'SOLVED_INTEGER'});
  const active=c.advise(p,2000);
  worker.emit('error',new Error('synthetic worker error'));
  unavailable(await active,'PREPARATION_PENDING');assert.equal(c.state(),'WORKER_UNAVAILABLE');
});
test('native worker runs off the caller loop and matches every cold action', {skip:!binary},async t=>{
  const p=board(),c=makePreparedController(binary);t.after(()=>c.close());
  let beats=0;const timer=setInterval(()=>beats++,10);t.after(()=>clearInterval(timer));
  c.prepare(p.scorecard);
  unavailable(await c.advise(p),'PREPARATION_PENDING');
  await waitReady(c);assert.equal(c.state(),'SOLVED_INTEGER');assert(beats>0);
  for(const q of [p,{...p,rollsRemaining:1,currentDice:[1,2,3,4,5]},{...p,rollsRemaining:0,currentDice:[3,3,4,5,6]}]){
    const warm=await c.advise(q,3000),cold=nativeImpactVsV1(binary,q,{cap:400000});
    assert.equal(warm.method,'exact');assert.deepEqual(warm,cold);
  }
});
test('real native state limit returns only a V1 fallback', {skip:!binary},async t=>{
  const p=board(1,10),c=makePreparedController(binary,{capTen:1});t.after(()=>c.close());
  c.prepare(p.scorecard);await waitReady(c);
  unavailable(await c.advise(p),'STATE_LIMIT');
});
