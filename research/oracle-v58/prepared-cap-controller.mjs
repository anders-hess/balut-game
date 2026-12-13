import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {exactImpactVsV1} from './exact-impact-vs-v1.mjs';

const fingerprint=card=>JSON.stringify(CATEGORIES.map(c=>card[c]));
const fallback=(p,status)=>exactImpactVsV1(p,()=>({status}));
const ignored=()=>({method:'ignored',reason:'SUPERSEDED_REQUEST'});

// Node-only research integration. Keep exactly one active native preparation
// and one latest board queued. A superseded native process still has its own
// timeout; its result can never be returned for another board or later request.
export function makePreparedController(binary,{nativeTimeout=30000,capNine=400000,capTen=250000,
  startWorker=()=>new Worker(new URL('./prepared-cap-worker.mjs',import.meta.url),{workerData:{binary,nativeTimeout}})}={}){
  const worker=startWorker();
  let current=null,active=null,query=null,adviceInFlight=null,next=0,dead=false,closing=null;
  function settle(q,value){
    if(query!==q)return;
    query=null;clearTimeout(q.timer);q.resolve(value);
  }
  function dispatch(){
    if(dead||active||adviceInFlight||!current||current.status!=='QUEUED')return;
    current.status='PREPARATION_PENDING';active=current.id;
    worker.postMessage({type:'prepare',id:current.id,scorecard:current.scorecard,cap:current.cap});
  }
  function dispatchAdvice(){
    if(dead||adviceInFlight||active||!query)return;
    const q=query;
    if(performance.now()>=q.deadline){settle(q,fallback(q.p,'PREPARATION_PENDING'));return;}
    adviceInFlight=q.id;
    worker.postMessage({type:'advise',id:q.id,board:q.board,position:q.p});
  }
  function finishClose(){
    if(closing&&!closing.terminating&&!active&&!adviceInFlight){
      closing.terminating=true;
      closing.resolve(worker.terminate());
    }
  }
  function disconnect(){
    dead=true;active=null;adviceInFlight=null;
    finishClose();
    if(query)settle(query,fallback(query.p,'PREPARATION_PENDING'));
  }
  worker.on('error',disconnect);
  worker.on('exit',disconnect);
  worker.on('message',m=>{
    if(dead&&!closing)return;
    if(m.type==='prepared'){
      if(m.id!==active)return;
      active=null;
      if(dead){finishClose();return;}
      if(current?.id===m.id){
        assert(['SOLVED_INTEGER','STATE_LIMIT','TIMEOUT'].includes(m.status));
        current.status=m.status;
      }
      dispatch();
    }else if(m.type==='advice'&&m.id===adviceInFlight){
      adviceInFlight=null;
      if(dead){finishClose();return;}
      if(query?.id===m.id&&current?.id===m.board&&query.board===m.board){
        if(performance.now()>=query.deadline)settle(query,fallback(query.p,'PREPARATION_PENDING'));
        else settle(query,m.value);
      }
      dispatch();
      dispatchAdvice();
    }
  });
  return {
    prepare(scorecard){
      if(dead)return;
      const key=fingerprint(scorecard);
      if(current?.key===key)return;
      if(query)settle(query,ignored());
      const n=CATEGORIES.reduce((s,c)=>s+scorecard[c].filter(x=>x===null).length,0);
      current={id:++next,key,scorecard:structuredClone(scorecard),cap:n===10?capTen:capNine,
        status:n>=1&&n<=10?'QUEUED':'OUTSIDE_EXACT_WINDOW'};
      dispatch();
    },
    advise(p,ms=100){
      assert(Number.isFinite(ms)&&ms>=0);
      if(query)settle(query,ignored());
      if(dead||!current)return Promise.resolve(fallback(p,'PREPARATION_PENDING'));
      if(current.key!==fingerprint(p.scorecard))return Promise.resolve(fallback(p,'STALE_PREPARATION'));
      if(current.status!=='SOLVED_INTEGER'||!ms)return Promise.resolve(fallback(p,
        current.status==='QUEUED'||current.status==='SOLVED_INTEGER'?'PREPARATION_PENDING':current.status));
      return new Promise(resolve=>{
        const q={id:++next,board:current.id,p:structuredClone(p),resolve,deadline:performance.now()+ms};
        query=q;
        q.timer=setTimeout(()=>settle(q,fallback(q.p,'PREPARATION_PENDING')),ms);
        dispatchAdvice();
      });
    },
    state(){return dead?'WORKER_UNAVAILABLE':current?.status??'IDLE';},
    close(){
      if(closing)return closing.promise;
      if(query)settle(query,ignored());
      dead=true;
      let resolve;
      const promise=new Promise(r=>resolve=r);
      closing={promise,resolve};
      finishClose();
      return promise;
    }
  };
}
