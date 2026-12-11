import sys
import json
from collections import Counter
from statistics import median, mean, stdev
from math import sqrt

root = sys.argv[1]
load = lambda file: [json.loads(l) for l in open(file)]
den = 7776**30
base = load("exact-category-eleven-cohort-results.jsonl")
prev = base
assert len(base) == 48
for cap in (25000,100000,250000):
    rows = base if cap == 25000 else load(f"{root}/{cap}.jsonl")
    assert len(rows) == 48
    for i, row in enumerate(rows):
        before = prev[i]
        assert row['seed'] == 4258881000+i
        for key in ('seed','left','dice','open','scores','v1'):
            assert row[key] == before[key]
        for x,y in zip(before['values'],row['values'],strict=True):
            if 'n' in x:
                assert y.get('n')==x['n'], (cap,row['seed'])
    prev = rows
    counts = Counter(v.get('limit','EXACT') for x in rows for v in x['values'])
    full = [x for x in rows if x['full']]
    changed = [x for x in full if x['best']!=x['v1']]
    gain = [int(x['gain'])/den for x in rows]
    transitions = Counter(('positive' if x['scores'][x['v1']]>0 else 'scratch') +
                          ' to ' + ('positive' if x['scores'][x['best']]>0 else 'scratch')
                          for x in changed)
    print(cap, dict(counts), "complete", len(full), "changed",len(changed),
          "policy gain",mean(gain),"conditional gain",mean([int(x['gain'])/den for x in full]) if full else None,
          "transitions", dict(transitions))
    m = mean(gain)
    h = 2.011741 * stdev(gain) / sqrt(len(gain))
    v1_solved = sum('n' in x['values'][x['v1']] for x in rows)
    partial_pairs = sum(not x['full'] and 'n' in x['values'][x['v1']]
                        and sum('n' in v for v in x['values']) > 1 for x in rows)
    print("  nominal paired 95%", (m-h,m+h), "exact v1 successors",v1_solved,
          "partial exact v1/challenger pairs",partial_pairs)
    if cap != 25000:
        timing = sorted(x['decisionMs']/1000 for offset in range(0,48,6)
                        for x in load(f"{root}/{cap}-{offset}.timing"))
        print("  s median",median(timing),"p95",timing[45],"max",timing[-1],
              "gain max",max(gain))
        for x in changed:
            print("  ",x['seed'],x['open'][x['v1']],x['scores'][x['v1']],
                  x['open'][x['best']],x['scores'][x['best']],round(int(x['gain'])/den,5))
