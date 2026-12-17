"""Design-weighted estimates conditional on the screened prefix cohort."""
import json
import sys
from statistics import mean, variance
from math import sqrt
d=json.load(open(sys.argv[1]))
for phase,c in d['census'].items():
    rows=[r for r in d['rows'] if r['phase']==phase]
    for k,contrast in enumerate(['flex-v1','flex-prior','prior-v1']):
        effect=var=0
        for stratum in ['common','changed']:
            group=[r for r in rows if r['stratum']==stratum]
            n,N=len(group),c[stratum]
            if not N: continue
            assert n==min(3,N)
            samples=[[x[k] for x in r['paths']] for r in group]
            means=list(map(mean,samples))
            within=mean(variance(s)/len(s) for s in samples)
            weight=N/c['seen']
            effect+=weight*mean(means)
            # Between-sampled-root variation includes suffix noise. Restore
            # the sampled fraction of that noise when applying the finite correction.
            f=n/N
            var+=weight**2*((1-f)*(variance(means) if n>1 else 0)+f*within)/n
        low=min(rows,key=lambda r:r['means'][k]['mean'])
        print(phase,contrast,round(effect,6),[round(effect+sign*1.96*sqrt(var),6) for sign in [-1,1]],'worst',low['seed'],low['means'][k])
