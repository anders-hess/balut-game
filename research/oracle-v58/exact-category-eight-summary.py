import json
import sys
from statistics import mean, stdev
from math import sqrt
from scipy.stats import t

rows = [json.loads(line) for line in open(sys.argv[1])]
assert [r['seed'] for r in rows] == list(range(4258781000,4258781128))
den = 7776**21
def report(label, subset, metric):
    values = [metric(r)/den for r in subset]
    if not values:
        print(label, 'empty')
        return
    mu = mean(values)
    radius = t.ppf(.975,len(values)-1)*stdev(values)/sqrt(len(values)) if len(values)>1 else float('nan')
    print(label,len(values),'positive/negative',sum(x>0 for x in values),sum(x<0 for x in values),
          'sum/mean/CI',sum(values),mu,(mu-radius,mu+radius))
def gain(r):
    return int(r['gain'])
def heuristic(r):
    return int(r['q'][r['heuristic']])-int(r['q'][r['v1']])
report('exact gain',rows,gain)
report('heuristic gain',rows,heuristic)
print('legal actions',sum(len(r['q']) for r in rows),'multiway max',sum(r['ties']>1 for r in rows),
      'v1 best in tie',sum(r['ties']>1 and gain(r)==0 for r in rows),
      'heuristic switches',sum(r['heuristic']!=r['v1'] for r in rows))
for left in (0,1,2):
    report('rerolls left '+str(left),[r for r in rows if r['left']==left],gain)
for a in (True,False):
    for b in (True,False):
        report(('positive' if a else 'scratch')+' to '+('positive' if b else 'scratch'),
               [r for r in rows if gain(r)>0 and (r['scores'][r['v1']]>0)==a and
                (r['scores'][r['best']]>0)==b],gain)
print('v1 scratch stops',sum(r['scores'][r['v1']]==0 for r in rows))
for r in sorted(rows,key=gain,reverse=True)[:3]:
    print(r['seed'],r['dice'],r['open'][r['v1']],r['open'][r['best']],gain(r)/den)
