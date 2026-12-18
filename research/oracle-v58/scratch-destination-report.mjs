import {readFileSync} from 'node:fs';
import {summarize} from './paired-benchmark.mjs';
const d=JSON.parse(readFileSync(process.argv[2],'utf8'));
const rows=d.roots.map(r=>({
 seed:r.seed,phase:r.phase,kind:r.kind,base:r.base,v1:r.v1,alt:r.actions[r.altIndex].category,
 screen:summarize(r.screen.map(r=>r[1])),control:summarize(r.control.map(r=>r[1])),
 legal:r.actions.map(a=>[a.category,a.smallPoints]),
}));
const scopes=['opening','midgame','balutAvailable','balutFull','alreadyScratchBalut'];
const groups=Object.fromEntries(scopes.map(k=>[k,rows.filter(r=>r.phase===k||r.kind===k)]).filter(([,r])=>r.length).map(([k,r])=>[k,{
 n:r.length,better:r.filter(x=>x.control.mean>0).length,
 control:summarize(r.map(x=>x.control.mean)),worst:r.reduce((a,b)=>a.control.mean<b.control.mean?a:b)
}]));
console.log(JSON.stringify({counts:d.counts,groups,rows}));
