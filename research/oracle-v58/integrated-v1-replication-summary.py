"""Paired end-to-end outcomes on the 128 prelocked replication streams."""
import json
import sys
from collections import Counter
from math import sqrt
from statistics import mean, stdev
from scipy.stats import t

rows = [json.loads(line) for line in open(sys.argv[1])]
assert [r['seed'] for r in rows] == list(range(4258841000,4258841128))
def report(label,vals):
    m=mean(vals)
    radius=t.ppf(.975,len(vals)-1)*stdev(vals)/sqrt(len(vals))
    print(label,m,m-radius,m+radius,'better/worse/equal',
          sum(v>0 for v in vals),sum(v<0 for v in vals),sum(v==0 for v in vals),
          'worst/best',(min(vals),rows[vals.index(min(vals))]['seed']),
          (max(vals),rows[vals.index(max(vals))]['seed']))
for a,b in [('candidate','v1'),('tail7','v1'),('window','v1'),('candidate','tail7'),('window','tail7'),('candidate','window')]:
    report(f'{a}-{b} realized',[r[a]['bp']-r[b]['bp'] for r in rows])
for a,b in [('candidate','tail7'),('window','tail7'),('candidate','window')]:
    report(f'{a}-{b} integrated endpoint',
           [(int(r[a]['endpoint'])-int(r[b]['endpoint']))/(7776**21) for r in rows])
for a in ('v1','tail7','window','candidate'):
    print(a,'mean BP',mean(r[a]['bp'] for r in rows),
          'tail attempted/exact/overrides',*[sum(r[a][k] for r in rows) for k in ('decisions','exact','exactFlip')],
          'fallback',Counter(reason for r in rows for _,_,reason in r[a]['fallback']))
    print(a,'category changes',Counter(t for r in rows for t,_,_ in r[a]['changes']))
    print(a,'category coverage',Counter((t,status) for r in rows for t,status in r[a]['window']))
