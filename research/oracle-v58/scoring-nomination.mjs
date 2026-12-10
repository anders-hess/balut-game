import assert from 'node:assert/strict';
export const positiveScore=(a)=>a?.type==='SCORE_NOW'&&(a.smallPoints??a.score)>0;
export function scoringNominees(ranked, baseline) {
  const v1=ranked.find(a=>a.id===baseline);
  assert(v1,'baseline must be a legal move');
  if(!positiveScore(v1))return {original:null,scoreOnly:null,reason:'BASELINE_NOT_POSITIVE_SCORE'};
  const alternatives=ranked.filter(({id})=>id!==baseline);
  const old=positiveScore(alternatives[0])?alternatives[0]:null;
  const scoreOnly=alternatives.find(positiveScore)??null;
  if(old)assert.equal(old,scoreOnly);
  return {original:old,scoreOnly,reason:scoreOnly?(old?'ALREADY_ELIGIBLE':'NEWLY_ELIGIBLE'):'NO_POSITIVE_SCORE_ALTERNATIVE'};
}
