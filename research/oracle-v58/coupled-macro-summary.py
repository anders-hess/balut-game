import json
from pathlib import Path
from statistics import mean
rows=list(map(json.loads,Path(__file__).with_name('coupled-macro-results.jsonl').read_text().splitlines()))
assert len(rows)==24
for group in (rows[:8],rows[8:16],rows[16:],rows):
 losses=[[],[]];gain=[]
 for r in group:
  q=list(map(int,r['q']))
  for j,k in enumerate(['inc','pick']):losses[j].append((max(q)-q[r[k]])/7776**12)
  gain.append(losses[0][-1]-losses[1][-1])
 print(group[0]['fields'],len(group),[mean(x) for x in losses],sum(r['inc']!=r['pick'] for r in group),sum(v>0 for v in gain),sum(v<0 for v in gain),min(gain),max(gain))
