import {readFileSync} from 'node:fs';
import {summarize} from './paired-benchmark.mjs';
const read=f=>JSON.parse(readFileSync(f,'utf8'));
const old=read('scratch-frontier-results.json'), fresh=read(process.argv[2]);
const ids=['frozen','v1','prior','flex','corrected','screenBest'];
const arm=(r,i)=>summarize(r.control.map(row=>row[r.choices[i]]));
const groups={all:fresh.roots};
for(const r of fresh.roots){
 (groups[r.phase]??=[]).push(r);
 (groups[r.kind]??=[]).push(r);
}
const stats=Object.fromEntries(Object.entries(groups).map(([k,rs])=>[k,Object.fromEntries(ids.map((a,i)=>[a,{
 n:rs.length,
 switch:rs.filter(r=>r.choices[i]!==r.choices[0]).length,
 avg:summarize(rs.map(r=>arm(r,i).mean)),
 rmse:i>=2&&i<=4?Math.sqrt(rs.reduce((s,r)=>{
   const p=r[ids[i]],b=p[r.baseIndex];
   return s+p.reduce((u,v,j)=>u+(v-b-summarize(r.control.map(x=>x[j])).mean)**2/p.length,0);
 },0)/rs.length):null
}]))]));
const audit=(r,oldFormat)=>({
 seed:r.seed,phase:r.phase,kind:r.kind,base:r.base,
 actions:r.actions.map(a=>[a.category,a.smallPoints]),ceilings:r.ceilings,
 picked:Object.fromEntries((oldFormat?ids.slice(0,4):ids).map((a,i)=>[a,{cat:r.actions[r.choices[i]].category,...arm(r,i)}])),
});
console.log(JSON.stringify({counts:fresh.counts,stats,diagnostic:old.roots.filter(r=>r.phase==='opening').map(r=>audit(r,true)),fresh:fresh.roots.map(r=>audit(r,false))}));
