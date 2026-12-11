"""Audit coverage, conservative policy values and exact paired differences."""
import json
import sys
from collections import Counter
from math import sqrt
from statistics import mean, stdev
from scipy.stats import t

rows = [json.loads(line) for line in open(sys.argv[1])]
assert [r['seed'] for r in rows] == list(range(4258801000,4258801064))
den = 7776**27
print('roots',Counter(r['status'] for r in rows))
print('aftercards',Counter(v['status'] for r in rows for v in r['values']))
print('fallback policy mean bounds',*[sum(int(r[k]) for r in rows)/den/len(rows) for k in ('gainLo','gainHi')])
exact = [r for r in rows if r['status']=='exact']
x = [int(r['gainLo'])/den for r in exact]
if len(x)>1:
    m=mean(x)
    radius=t.ppf(.975,len(x)-1)*stdev(x)/sqrt(len(x))
    print('exact mean/nominal 95% CI',m,m-radius,m+radius)
def kind(r,k):
    return 'positive' if r['scores'][r[k]] else 'scratch'
print('v1 category type',Counter(kind(r,'v1') for r in rows))
print('rolls left (total, changes)',[(n,sum(r['left']==n for r in rows),
      sum(r['left']==n and r['best']!=r['v1'] for r in rows)) for n in (2,1,0)])
print('multiple certified tops',sum(len(r['tops'])>1 for r in rows))
changes=[r for r in rows if r['best']!=r['v1']]
for r in changes:
    assert r['best'] in r['tops'] and int(r['gainLo'])>0
for a in ('positive','scratch'):
    for b in ('positive','scratch'):
        z=[r for r in changes if kind(r,'v1')==a and kind(r,'best')==b]
        print(a,b,len(z),sum(int(r['gainLo']) for r in z)/den)
for r in sorted(changes,key=lambda row:int(row['gainLo']),reverse=True)[:3]:
    print(r['seed'],r['dice'],r['open'][r['v1']],r['open'][r['best']],int(r['gainLo'])/den)
print('fallback with exact non-certified improvement',sum(r['best']==r['v1'] and bool(r['exactBeatsUncertified']) for r in rows))
gain_lo = [int(r['gainLo'])/den for r in rows]
gain_hi = [int(r['gainHi'])/den for r in rows]
if gain_lo == gain_hi:
    m=mean(gain_lo)
    radius=t.ppf(.975,len(rows)-1)*stdev(gain_lo)/sqrt(len(rows))
    print('all-start realized fallback-policy mean/nominal 95% CI',m,m-radius,m+radius)
