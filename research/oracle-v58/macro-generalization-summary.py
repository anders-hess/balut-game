import json
from statistics import mean
from pathlib import Path
rows=list(map(json.loads,Path(__file__).with_name('macro-generalization-results.jsonl').read_text().splitlines()))
for family in dict.fromkeys(tuple(r['fields']) for r in rows):
 g=[r for r in rows if tuple(r['fields'])==family]
 def loss(r,k):
  q=list(map(int,r['q']));return (max(q)-q[r[k]])/7776**(3*(r['h']-1))
 print(family,[mean(loss(r,k) for r in g) for k in ('inc','oldPick','pick')])
 for k in ('inc','oldPick'):
  d=[loss(r,k)-loss(r,'pick') for r in g];print(k,sum(r[k]!=r['pick'] for r in g),sum(v>0 for v in d),sum(v<0 for v in d),min(d),max(d))
print('strict value raises',sum(int(a)>int(b) for r in rows for a,b in zip(r['macro'],r['original'])))
