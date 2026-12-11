"""Summarize paired realized BP and the exact common-tail endpoint."""
import json
import sys
from collections import Counter
from math import sqrt
from statistics import mean, stdev
from scipy.stats import t

rows = [json.loads(line) for line in open(sys.argv[1])]
assert [r['seed'] for r in rows] == list(range(4258831000,4258831032))
def report(label,vals):
    m=mean(vals)
    radius=t.ppf(.975,len(vals)-1)*stdev(vals)/sqrt(len(vals))
    print(label,m,m-radius,m+radius,'better/worse/equal',
          sum(v>0 for v in vals),sum(v<0 for v in vals),sum(v==0 for v in vals),
          'worst/best',(min(vals),rows[vals.index(min(vals))]['seed']),
          (max(vals),rows[vals.index(max(vals))]['seed']))
for a,b in [('candidate','v1'),('tail7','v1'),('candidate','tail7')]:
    report(f'{a}-{b} realized',[r[a]['bp']-r[b]['bp'] for r in rows])
report('candidate-tail7 integrated endpoint',
       [(int(r['candidate']['endpoint'])-int(r['tail7']['endpoint']))/(7776**21) for r in rows])
for a in ('v1','tail7','candidate'):
    print(a,'mean BP',mean(r[a]['bp'] for r in rows),
          'tail attempted/exact/overrides',*[sum(r[a][k] for r in rows) for k in ('decisions','exact','exactFlip')],
          'fallback',Counter(reason for r in rows for _,_,reason in r[a]['fallback']))
print('category changes',Counter(t for r in rows for t,_,_ in r['candidate']['changes']))
print('category coverage',Counter((t,status) for r in rows for t,status in r['candidate']['window']))
