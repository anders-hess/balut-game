import assert from 'node:assert/strict';
import {filledBounds} from './filled-category-reach.mjs';
for (const [cat,points] of [['fullHouse',3],['straight',4]]){
  for(let i=0;i<81;i++){
    const slots=Array.from({length:4},(_,j)=>[null,0,20][Math.floor(i/3**j)%3]);
    // Independently enumerate whether each open slot eventually scores.
    const all=[...Array(16)].map((_,mask)=>slots.every((x,j)=>x??(mask&(1<<j)))?points:0);
    assert.deepEqual(filledBounds(slots,cat),[Math.min(...all),Math.max(...all)]);
  }
}
