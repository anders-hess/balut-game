import json
import statistics as st
import sys
from collections import Counter
from math import sqrt

rows = [json.loads(line) for line in open(sys.argv[1])]
assert [r['seed'] for r in rows] == list(range(4258851000, 4258851064))
d = 7776**21
proposals = [r for r in rows if 'evalPanel' in r]
for r in proposals:
    assert r['accept'] == (int(r['check']['sum']) > 0)
    assert r['base'] != r['candidate']
values = [int(r.get('evalPanel', {}).get('sum', 0)) / (24*d) for r in rows]
gated = [x if r.get('accept') else 0 for r, x in zip(rows, values)]
direct = [b-a for a,b in zip(values,gated)]
def summary(xs):
    m = st.mean(xs)
    hw = 1.998341 * st.stdev(xs) / sqrt(len(xs))
    return dict(mean=m, low=m-hw, high=m+hw,
                positive=sum(x>0 for x in xs), negative=sum(x<0 for x in xs),
                tied=sum(x==0 for x in xs))
print(f"Eligible {sum(r['eligible'] for r in rows)}/{len(rows)}, "
      f"proposed {len(proposals)}, accepted {sum(r['accept'] for r in proposals)}")
print("Eligible by horizon:", dict(sorted(Counter(r['t'] for r in rows if r['eligible']).items())))
for label, xs in [('frozen - v1', values), ('gated - v1', gated), ('gated - frozen', direct)]:
    print(label, summary(xs))
for r,x in zip(rows,values):
    if 'accept' in r:
        print(r['seed'], r['t'], r['base'], r['candidate'], r['accept'],
              f"check={int(r['check']['sum'])/(16*d):+.6f}",f"test={x:+.6f}")
