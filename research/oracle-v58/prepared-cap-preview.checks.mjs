import assert from 'node:assert/strict';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {setTimeout as delay} from 'node:timers/promises';
import {makePreview} from './prepared-cap-preview.mjs';

const binary=process.env.ORACLE_NATIVE_PREP;
const unwrap=async r=>{assert.equal(r.status,200);return r.json();};
const noRows=(r,s)=>{assert.equal(r.method,'unavailable');assert.equal(r.reason,s);assert(!('rows' in r));};
async function advice(url,revision,example=0,stage=0){
  return unwrap(await fetch(url+'/advice?eksempel='+example+'&kast='+stage+'&revision='+revision));
}
async function prepare(url,example=0){
  return unwrap(await fetch(url+'/prepare?eksempel='+example,{method:'POST'}));
}
test('real HTTP and native worker: pending, exact, stale revision, capped', {skip:!binary},async t=>{
  const d=await makePreview(binary,{capTen:1});t.after(()=>d.close());
  const html=await (await fetch(d.url)).text();assert.match(html,/Oracle: Hvad er valget værd/);
  const a=await prepare(d.url);
  noRows(await advice(d.url,a.revision),'PREPARATION_PENDING');
  const end=Date.now()+20000;let r;
  do{await delay(35);r=await advice(d.url,a.revision);}while(r.method!=='exact'&&Date.now()<end);
  assert.equal(r.method,'exact');assert(r.rows.length>1);
  assert.equal(r.rows.filter(x=>x.recommended).length,1);assert.equal(r.rows.filter(x=>x.baseline).length,1);
  assert.match(r.rows[0].expected,/^-?\d+,\d\d$/);
  for(const stage of [1,2])assert.equal((await advice(d.url,a.revision,0,stage)).method,'exact');
  const b=await prepare(d.url,1);
  const stale=await fetch(d.url+'/advice?eksempel=0&kast=0&revision='+a.revision);
  assert.equal(stale.status,409);
  assert.equal((await fetch(d.url+'/prepare?eksempel=999',{method:'POST'})).status,400);
  const capEnd=Date.now()+10000;
  do{await delay(35);r=await advice(d.url,b.revision,1);}while(r.reason==='PREPARATION_PENDING'&&Date.now()<capEnd);
  noRows(r,'STATE_LIMIT');
});
test('client clears numbers on new roll and ignores old HTTP response', {skip:!binary},async t=>{
  const d=await makePreview(binary,{capTen:1});t.after(()=>d.close());
  const markup=await (await fetch(d.url)).text();
  const js=markup.match(/<script>([\s\S]*)<\/script>/)[1];
  const element=()=>({value:'0',textContent:'',hidden:true,disabled:false,children:[],
    append(v){this.children.push(v);},replaceChildren(){this.children=[];}});
  const all=Object.fromEntries(['example','stage','prepare','show','dice','status','recommendation','numbers'].map(k=>[k,element()]));
  const body=element();
  const doc={getElementById:k=>all[k],querySelector:()=>body,createElement:()=>element()};
  const ok=value=>({status:200,ok:true,json:async()=>value});
  let response=async()=>ok({revision:1,turns:9});
  runInNewContext(js,{document:doc,fetch:(...args)=>response(...args)});
  await all.prepare.onclick();
  assert.equal(all.show.disabled,false);
  const row={label:'Behold 6 og 6',expected:'8,00',delta:'+0,18',recommended:true,baseline:false};
  const exact={method:'exact',dice:[1,2,3,4,5],message:'Eksakt',recommended:row.label,rows:[row]};
  response=async()=>ok(exact);await all.show.onclick();
  assert.equal(all.numbers.hidden,false);assert.equal(body.children[0].children[2].textContent,'+0,18');
  let respond;
  response=()=>new Promise(r=>respond=r);
  const asked=all.show.onclick();all.stage.value='1';all.stage.onchange();
  respond(ok(exact));await asked;
  assert.equal(all.numbers.hidden,true);assert.equal(body.children.length,0);
  response=async()=>ok({...exact,method:'unavailable',message:'Beregner',rows:[row]});
  await all.show.onclick();
  assert.equal(all.numbers.hidden,true);assert.equal(body.children.length,0);
});
