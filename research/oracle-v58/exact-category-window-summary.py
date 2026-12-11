"""Paired expected final scores conditional on the seven-turn boundary."""
import json
import sys
from collections import Counter
from math import sqrt
from statistics import mean, stdev
from scipy.stats import t

rows = [json.loads(line) for line in open(sys.argv[1])]
replication = sys.argv[2:] == ['replication']
first, count = (4258821000,128) if replication else (4258811000,64)
assert [r['seed'] for r in rows] == list(range(first,first+count))
den = 7776**21
for a,b in [('ten','v1'),('window','v1'),('window','ten')]:
    vals = [(int(r[a]['q'])-int(r[b]['q']))/den for r in rows]
    m=mean(vals)
    radius=t.ppf(.975,len(vals)-1)*stdev(vals)/sqrt(len(vals))
    print(f'{a}-{b}',m,m-radius,m+radius,'better/worse',
          sum(v>0 for v in vals),sum(v<0 for v in vals),
          'worst/best',(min(vals),rows[vals.index(min(vals))]['seed']),
          (max(vals),rows[vals.index(max(vals))]['seed']))
for turn in (10,9,8):
    steps=[s for r in rows for s in r['window']['steps'] if s['turn']==turn]
    assert len(steps)==len(rows)
    changed=[s for s in steps if s['chosen']!=s['v1']]
    assert all(int(s['bestLo'])>0 for s in changed)
    print(turn,Counter(s['status'] for s in steps),'changed',len(changed))
switch_counts=Counter(sum(s['chosen']!=s['v1'] for s in r['window']['steps']) for r in rows)
print('switches per window game',switch_counts)
assert all(r['ten']['steps'][0]==r['window']['steps'][0] for r in rows)

if replication:
    for kind in ('positive','scratch'):
        group = [r for r in rows if r['initialType']==kind]
        print('initial',kind,len(group),'mean full window vs v1',
              mean((int(r['window']['q'])-int(r['v1']['q']))/den for r in group))
    worst = min(rows,key=lambda r:int(r['window']['q'])-int(r['v1']['q']))
    print('worst full window seed and decisions',worst['seed'],worst['window']['steps'])
