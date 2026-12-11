import json,sys
from collections import Counter
from math import sqrt
from statistics import mean,stdev
from scipy.stats import t

rows=[json.loads(line) for line in open(sys.argv[1])]
assert [r['seed'] for r in rows]==list(range(4258881000,4258881048))
den=7776**30
for r in rows:
    vals=r['values']; v=r['v1']; j=r['best']
    assert len(vals)==len(r['scores'])==len(r['open'])
    assert r['full']==all('n' in a for a in vals)
    if r['full']:
        q=[int(a['n']) for a in vals]
        assert q[j]==max(q) and int(r['gain'])==max(q)-q[v]
        assert j==v or q[j]>q[v]
    else:
        assert j==v and int(r['gain'])==0
print('action statuses',Counter(a.get('limit','exact') for r in rows for a in r['values']))
for label,group in [('all',rows),('exact',[r for r in rows if r['full']])]:
    x=[int(r['gain'])/den for r in group]
    if not x:
        print(label,'no fully solved roots; conditional regret unavailable')
    if len(x)>1:
        m=mean(x);rad=t.ppf(.975,len(x)-1)*stdev(x)/sqrt(len(x))
        print(label,len(x),sum(n>0 for n in x),m,m-rad,m+rad)
for a in (True,False):
    for b in (True,False):
        sel=[r for r in rows if r['best']!=r['v1'] and (r['scores'][r['v1']]>0)==a and (r['scores'][r['best']]>0)==b]
        print('positive from/to',a,b,len(sel),sum(int(r['gain']) for r in sel)/den)
for r in sorted((r for r in rows if int(r['gain'])>0),key=lambda r:int(r['gain']),reverse=True)[:3]:
    print(r['seed'],r['dice'],r['open'][r['v1']],r['open'][r['best']],int(r['gain'])/den)
print('actions per root by coverage',[(full,Counter(len(r['open']) for r in rows if r['full']==full)) for full in (True,False)])
