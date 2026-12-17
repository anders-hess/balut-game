import json
import sys
from math import sqrt
from statistics import mean, variance
from scipy.stats import t

data=json.load(open(sys.argv[1]))
for phase in ['opening','midgame']:
    roots=[r for r in data['roots'] if r['phase']==phase]
    signs=[]
    for r in roots:
        a,b=[r[k]['summary']['mean'] for k in ['first','control']]
        signs.append(a*b>0)
        print(r['seed'], r['base']['category'], r['alt']['category'],round(a,4),round(b,4),r['control']['summary']['approx95'])
    for key in ['first','control']:
        values=[r[key]['differences'] for r in roots]
        m=mean(map(mean,values))
        v=[variance(x)/len(x) for x in values]
        df=sum(v)**2/sum(z*z/(len(x)-1) for z,x in zip(v,values))
        rad=t.ppf(.975,df)*sqrt(sum(v))/len(v)
        print(phase,key,round(m,4),round(m-rad,4),round(m+rad,4))
    print('stable',sum(signs),'/',len(roots))
