"""Report within-root paired continuation intervals; no population pooling."""
import json
import sys
from math import sqrt
from statistics import mean, stdev
from scipy.stats import t
rows = [json.loads(line) for line in open(sys.argv[1])]
assert len(rows)==6 and [r['group'] for r in rows]==['worst']*2+['center']*2+['best']*2
den=7776**21
for i,r in enumerate(rows):
    assert (r['first'],r['count'],len(r['gains']))==(4237851000+32*i,24,24)
    vals=[int(v)/den for v in r['gains']]
    m=mean(vals)
    radius=t.ppf(.975,len(vals)-1)*stdev(vals)/sqrt(len(vals))
    print(r['seed'],r['group'],r['early'][0],r['dice'],
          'original full',round(int(r['recordedDiff'])/den,5),
          'original one change',round(int(r['original'])/den,5),
          'fresh mean+interval',[round(q,5) for q in (m,m-radius,m+radius)],
          'counts',sum(v>0 for v in vals),sum(v<0 for v in vals),sum(v==0 for v in vals))
