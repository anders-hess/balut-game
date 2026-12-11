"""Paired within a root, independent across horizons. Include all abstentions."""
import json
import sys
from math import sqrt
from statistics import mean, variance
from scipy.stats import t

rows=[json.loads(line) for line in open(sys.argv[1])]
assert [r['seed'] for r in rows]==list(range(4258871000,4258871128))
den=16*7776**21
samples={}
for horizon in (18,15):
    group=[r for i,r in enumerate(rows) if i%2==(horizon==15)]
    assert len(group)==64 and all(r['t']==horizon for r in group)
    print('horizon / eligible / direct switches / pooled switches:', horizon,
          sum(r['eligible'] for r in group),
          sum(r.get('choice')!=r.get('base') for r in group),
          sum(r.get('pooled')!=r.get('base') for r in group))
    for name in ('direct-v1','pooled-v1','direct-pooled'):
        def contrast(r):
            d,p=int(r.get('d',0)),int(r.get('p',0))
            return {'direct-v1':d,'pooled-v1':p,'direct-pooled':d-p}[name]/den
        x=[contrast(r) for r in group]
        samples[horizon,name]=x
        m=mean(x)
        h=t.ppf(.975,63)*sqrt(variance(x)/64)
        print(name,m,m-h,m+h,'win/loss/equal',sum(v>0 for v in x),sum(v<0 for v in x),x.count(0),
              'min/max',min(x),max(x))
for name in ('direct-v1','pooled-v1','direct-pooled'):
    x,y=(samples[h,name] for h in (18,15))
    a,b=variance(x)/64,variance(y)/64
    df=(a+b)**2/(a*a/63+b*b/63)
    m=mean(x)-mean(y)
    h=t.ppf(.975,df)*sqrt(a+b)
    print('18 minus 15',name,m,m-h,m+h)
print('exact7 evaluation endpoints and cold repeats:',
      sum(16*len(r['actions']) for r in rows if len(r.get('actions',[]))>1),
      sum(4*len(r['actions']) for r in rows if r.get('cold')))
