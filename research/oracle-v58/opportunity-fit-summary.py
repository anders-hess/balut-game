import json
from pathlib import Path
from statistics import mean,stdev

data=[json.loads(s) for s in Path(__file__).with_name('opportunity-fit-results.jsonl').read_text().splitlines()]
for turns in [24,16,None]:
    group=[r for r in data if r.get('split')=='test' and turns in (None,r['turns'])]
    d=[mean(r['labels']) for r in group]
    gain=[v*r['change'] for v,r in zip(d,group)]
    n=len(gain)
    radius=stdev(gain)/n**.5*({6:2.571,12:2.201}[n])
    print(turns,'n/switches/wins',n,sum(r['change'] for r in group),sum(x>0 for x in gain),
          'mean/lo/hi',*(round(v,4) for v in [mean(gain),mean(gain)-radius,mean(gain)+radius]),
          'regret base/model',round(mean(max(0,v) for v in d),4),round(mean(max(0,v)-g for v,g in zip(d,gain)),4),
          'worst',min(gain))
    if turns is None:
        for r,v in zip(group,d):
            if r['change']:print(r['seed'],r['inc'],r['alt'],round(r['forecast'],4),round(v,4),round(stdev(r['labels'])/len(r['labels'])**.5,4))
