import json
import sys
from statistics import mean, variance
from math import sqrt
from scipy.stats import t

data=json.load(open(sys.argv[1]))
for phase in ['opening','midgame']:
    roots=[r for r in data['roots'] if r['phase']==phase]
    print(phase,data['counts'][phase])
    for r in roots:
        print(r['seed'],r['group'],r['alt']['category'],r['alt']['smallPoints'],r['shape'],r['slots'],r['bank'],
              round(r['screen']['mean'],3),round(r['control']['mean'],3))
    for group in ['all','marked','ordinary','contrast']:
        rows=[r for r in roots if group in ['all','contrast'] or r['group']==group]
        n=len(rows)//2 if group=='contrast' else len(rows)
        m=sum(r['control']['mean']*(-1 if group=='contrast' and r['group']=='ordinary' else 1) for r in rows)/n
        v=[variance(r['control']['differences'])/len(r['control']['differences']) for r in rows]
        df=sum(v)**2/sum(x*x/(len(r['control']['differences'])-1) for x,r in zip(v,rows))
        rad=t.ppf(.975,df)*sqrt(sum(v))/n
        print(group,round(m,4),round(m-rad,4),round(m+rad,4))
