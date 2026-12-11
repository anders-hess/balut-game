"""Report paired t intervals in BP after subtracting exact integer numerators."""
import json
import sys
from statistics import mean, stdev
from math import sqrt
from scipy.stats import t

rows = [json.loads(line) for line in open(sys.argv[1])]
assert [r['seed'] for r in rows] == list(range(4258771000,4258771128))
den = 7776**22
for r in rows:
    assert int(r['interaction']) == int(r['optimal']) - int(r['fixed'])
    if r['changed']:
        (a,b),(c,d) = [list(map(int,row)) for row in r['cells']]
        assert [c-a,d-b,b-a] == [int(r[k]) for k in ('fixed','optimal','category')]
for label,group in [('all',rows),('eligible',[r for r in rows if r['eligible']]),
                    ('switched',[r for r in rows if r['changed']])]:
    for metric in (['fixed','optimal','interaction'] + (['category'] if label=='switched' else [])):
        x = [int(r[metric])/den for r in group]
        m = mean(x)
        radius = t.ppf(.975,len(x)-1)*stdev(x)/sqrt(len(x))
        low,high = min(x),max(x)
        print(label,len(x),metric,'mean, CI, wins/losses, min(seed), max(seed):',
              m,(m-radius,m+radius),sum(v>0 for v in x),sum(v<0 for v in x),
              (low,group[x.index(low)]['seed']),(high,group[x.index(high)]['seed']))
