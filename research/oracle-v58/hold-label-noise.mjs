import {collectHoldLabels} from './hold-label-sampling.mjs';
const binary=process.argv[2];
const rootBase=3820000000, continuationBase=3821000000;
const panels=[4,4,8]; // A, independent replicate B, held-out evaluation H
const roots=[],exact=[];
for(let i=0;i<24;i++) {
  const r=collectHoldLabels(binary,rootBase+i,continuationBase+i*32,16);
  if(r) roots.push(r);
}
for(let i=100;i<108;i++) {
  const r=collectHoldLabels(binary,rootBase+i,null,1,true);
  if(r) exact.push(r);
}
console.log(JSON.stringify({rootBase,continuationBase,panels,roots,exact}));
