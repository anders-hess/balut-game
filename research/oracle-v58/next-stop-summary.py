import json
from pathlib import Path
from statistics import mean,stdev
rows=[json.loads(s) for s in Path(__file__).with_name('next-stop-results.jsonl').read_text().splitlines()]
assert len(rows)==16
for seed in sorted({r['seed'] for r in rows}):
 group=[r for r in rows if r['seed']==seed]; old=[]; new=[]; gains=[]
 for r in group:
  scores=[]
  for a in r['arms']:
   base,alt=map(mean,zip(*a['outer']));pick=alt if a['change'] else base
   if a['change']:gains.append((a['inc'],a['alt'],round(alt-base,4)))
   scores.append((base,pick))
  old.append(scores[1][0]-scores[0][0]);new.append(scores[1][1]-scores[0][1])
 d=[b-a for a,b in zip(old,new)]
 # Lock root choices on first two environments; assess on last two.
 choices=[mean(x[:2])>0 for x in [old,new]]
 hold=mean(new[2:])
 regret=[max(0,hold)-c*hold for c in choices]
 print(seed,group[0]['root'],*[round(v,4) for v in (mean(old),mean(new),mean(d),stdev(d)/2)],gains,choices,[round(v,4) for v in regret])
