import json
from pathlib import Path
from statistics import mean,stdev
data=[json.loads(x) for x in Path(__file__).with_name('synthetic-family-results.jsonl').read_text().splitlines()]
for family in [4,5,None]:
 rows=[r for r in data if r.get('f',-1)>=4 and family in (None,r['f'])]
 losses=[[],[]];gain=[]
 for r in rows:
  q=list(map(int,r['q']));den=7776**(3*(r['h']-1))
  for k,name in enumerate(['inc','pick']):losses[k].append((max(q)-q[r[name]])/den)
  gain.append((q[r['pick']]-q[r['inc']])/den)
 print(family,len(rows),[mean(x) for x in losses],[x.count(0) for x in losses],sum(r['inc']!=r['pick'] for r in rows),sum(x>0 for x in gain),sum(x<0 for x in gain),min(gain))
for r in data:
 if 'natural' in r:print(r['h'],r['inc'],r['pick'],mean(r['diffs']),stdev(r['diffs'])/24**.5)
