import {parentPort,workerData} from 'node:worker_threads';
import {preparePlayerImpact,preparedPlayerImpact} from './prepared-player-impact.mjs';

let job=null,board=null;
parentPort.on('message',m=>{
  if(m.type==='prepare'){
    board=m.id;
    job=preparePlayerImpact(workerData.binary,m.scorecard,{cap:m.cap,timeoutMs:workerData.nativeTimeout});
    parentPort.postMessage({type:'prepared',id:m.id,status:job.plan.status});
  }else if(m.type==='advise'&&m.board===board){
    const value=preparedPlayerImpact(m.position,job,performance.now());
    parentPort.postMessage({type:'advice',id:m.id,board:m.board,value});
  }
});
