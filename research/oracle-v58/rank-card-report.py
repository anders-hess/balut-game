"""Paired comparisons within each fixed action slate."""
import sys,json
from itertools import combinations
from statistics import mean,stdev
from math import sqrt
from scipy.stats import t

data=json.load(open(sys.argv[1]))
for phase,census in data['census'].items():
    cases=[r for r in data['rows'] if r['phase']==phase]
    print(phase,census)
    summary=[]
    for r in cases:
        paths=r['paths']
        n=len(paths)
        values=list(map(mean,zip(*paths)))
        m=len(values)
        assert m>=3 and len(set(json.dumps(a,sort_keys=True) for a in r['actions']))==m
        best=max(range(m),key=values.__getitem__)
        clear=set()
        # Simultaneous two-sided intervals across all pairs on this card.
        crit=t.ppf(1-.025/(m*(m-1)/2),n-1)
        for a,b in combinations(range(m),2):
            d=[p[a]-p[b] for p in paths]
            dbar=mean(d)
            if abs(dbar)>crit*stdev(d)/sqrt(n):
                clear.add((a,b) if dbar>0 else (b,a))
        tops=[r[k] for k in ('base','top','gated')]
        losses=[values[best]-values[k] for k in tops]
        summary.append((values,tops,best,losses))
        print(r['seed'],'phase',phase,'actions',m,'V1/raw/gate',tops,'sample best',best,
              'stop' if best==0 else 'hold','losses',[round(x,3) for x in losses],
              'clear pairs',sorted(clear),'separated best',all((best,j) in clear for j in range(m) if j!=best))
    for i,label in enumerate(['V1','raw','gate']):
        wins=sum(abs(s[3][i])<1e-12 for s in summary)
        losses=[s[3][i] for s in summary]
        d=[s[0][s[1][i]]-s[0][s[1][0]] for s in summary]
        rad=t.ppf(.975,len(d)-1)*stdev(d)/sqrt(len(d))
        print(label,'sample winners',wins,'mean loss',round(mean(losses),4),'max loss',round(max(losses),4),
              'vs V1',round(mean(d),4),'nominal interval',tuple(round(mean(d)+k*rad,4) for k in (-1,1)))
