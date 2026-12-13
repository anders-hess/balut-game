import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {makePreparedController} from './prepared-cap-controller.mjs';
import {actionLabelDanish,signedExactDelta} from './action-impact-report.mjs';
import {reachFirstRoll} from './eight-turn-expectation.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';

const asBP=x=>Number(BigInt(x.numerator))/Number(BigInt(x.denominator));
const da=new Intl.NumberFormat('da-DK',{minimumFractionDigits:2,maximumFractionDigits:2});
const names={PREPARATION_PENDING:'Eksakt beregning er ikke klar. Her er v1’s råd.',
  STATE_LIMIT:'Beregningen nåede sit loft. Her er v1’s råd.',
  TIMEOUT:'Beregningen tog for lang tid. Her er v1’s råd.',
  STALE_PREPARATION:'Det forberedte råd gælder et andet scorekort. Her er v1’s råd.'};
export async function makePreview(binary,{port=0,capTen=250000}={}){
  const html=await readFile(new URL('./prepared-cap-preview.html',import.meta.url));
  const {guide}=cachedV1Guide();
  const examples=[reachFirstRoll(4259571000,guide,9,true),reachFirstRoll(4259311016,guide,10,true)];
  const c=makePreparedController(binary,{capTen});
  const send=(res,status,x,contentType='application/json; charset=utf-8')=>{
    res.writeHead(status,{'content-type':contentType,'cache-control':'no-store','x-content-type-options':'nosniff',
      'content-security-policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"});
    res.end(contentType.startsWith('application/json')?JSON.stringify(x):x);
  };
  let exampleIndex=0;
  let revision=0;
  const server=createServer(async(req,res)=>{
    const origin='http://127.0.0.1:'+server.address().port;
    if(req.headers.host!==origin.slice(7)||req.headers.origin&&req.headers.origin!==origin||
      req.headers['sec-fetch-site']==='cross-site')return send(res,403,{error:'Kun lokal forhåndsvisning'});
    const url=new URL(req.url,origin);
    if(req.method==='GET'&&url.pathname==='/')return send(res,200,html,'text/html; charset=utf-8');
    const chosen=url.searchParams.get('eksempel'),roll=url.searchParams.get('kast');
    if(!['0','1'].includes(chosen??'')||(roll!==null&&!['0','1','2'].includes(roll)))
      return send(res,400,{error:'Ukendt eksempel'});
    const index=Number(chosen),base=examples[index];
    if(req.method==='POST'&&url.pathname==='/prepare'&&roll===null){
      exampleIndex=index;revision++;c.prepare(base.scorecard);
      return send(res,200,{revision,turns:base.turnsRemaining});
    }
    if(req.method==='GET'&&url.pathname==='/advice'&&roll!==null){
      if(index!==exampleIndex||url.searchParams.get('revision')!==String(revision))
        return send(res,409,{method:'ignored'});
      const stamp=revision;
      const stage=Number(roll);
      const p=stage===0?base:{...base,rollsRemaining:2-stage,currentDice:stage===1?[1,2,3,4,5]:[3,3,4,5,6]};
      const r=await c.advise(p,250);
      if(stamp!==revision||r.method==='ignored')return send(res,409,{method:'ignored'});
      const shared={method:r.method,turns:p.turnsRemaining,dice:p.currentDice,rolls:p.rollsRemaining};
      if(r.method==='unavailable'){
        return send(res,200,{...shared,reason:r.reason,message:names[r.reason]??'Her er v1’s råd.',
          recommended:actionLabelDanish(r.fallback)});
      }
      const rows=r.rows.map(a=>({label:actionLabelDanish(a),expected:da.format(asBP(a.finalBP[0])),
        delta:signedExactDelta(a.deltaVsV1BP),recommended:a.id===r.recommendedId,baseline:a.id===r.v1ActionId}));
      return send(res,200,{...shared,message:'Eksakt beregnet med optimalt spil efter valget.',
        recommended:rows.find(a=>a.recommended).label,rows});
    }
    return send(res,404,{error:'Findes ikke'});
  });
  await new Promise((ok,fail)=>{server.once('error',fail);server.listen(port,'127.0.0.1',ok);});
  return {url:'http://127.0.0.1:'+server.address().port,close:async()=>{
    await Promise.all([new Promise((ok,fail)=>server.close(e=>e?fail(e):ok())),c.close()]);
  }};
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const demo=await makePreview(process.argv[2],{port:Number(process.argv[3]??18089),capTen:Number(process.argv[4]??250000)});
  console.log(demo.url);
  process.on('SIGINT',()=>void demo.close());process.on('SIGTERM',()=>void demo.close());
}
