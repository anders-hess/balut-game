import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const report=JSON.parse(readFileSync(new URL('./score-consensus-results.json',import.meta.url)));
for(const group of Object.values(report)) {
  assert(group.eligible<=group.n);
  assert(group.consensus.switches<=group.pool.switches);
  for(const k of ['v1','pool','consensus']) {
    const x=group[k];
    assert(x.wins+x.losses<=x.switches && x.switches<=group.eligible);
    assert(Math.abs((x.positiveSum+x.negativeSum)/group.n-x.mean)<1e-12);
    if(x.switches) assert(Math.abs(x.switchedMean*x.switches/group.n-x.mean)<1e-12);
  }
  assert(Math.abs(group.paired.mean-(group.consensus.mean-group.pool.mean))<1e-12);
}
for(const k of ['pool','consensus']) {
  const r=report.exact;
  assert(Math.abs(r.v1.regret-r[k].regret-r[k].mean)<1e-12);
}
console.log('PASS: denominators, coverage, gains, losses, paired effects and exact regret');
