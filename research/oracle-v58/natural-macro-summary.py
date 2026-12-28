import json,collections
from statistics import mean
from pathlib import Path
rows=list(map(json.loads,Path(__file__).with_name('natural-macro-results.jsonl').read_text().splitlines()))
assert [r['seed'] for r in rows]==list(range(984001000,984001032))
print('field counts',collections.Counter(len(r['fields']) for r in rows),'actions',sum(len(r['fields']) for r in rows))
print('next breakpoint distances',[max(300, 300+50*((r['small']-300)//50+1))-r['small'] for r in rows])
for g in [rows,[r for r in rows if r['supported']]]:
 if not g:continue
 print('n',len(g))
 for key in ['inc','oldPick','pick']:
  regret=[];gain=[]
  for r in g:
   q=list(map(int,r['q']));v=q[r[key]];regret.append((max(q)-v)/7776**21);gain.append((v-q[r['inc']])/7776**21)
   if key!='inc' and r[key]!=r['inc']:print(r['seed'],key,r['fields'][r['inc']],r['fields'][r[key]],gain[-1])
  print(key,mean(regret),mean(gain))
