import json
import statistics as st
from pathlib import Path

d=json.loads(Path(__file__).with_name('local-aftercard-control.json').read_text())
print('archive CV',d['cv'],'census',d['counts'])
for phase in ['opening','midgame','all']:
    rows=[r for r in d['roots'] if phase=='all' or r['phase']==phase]
    def ci(x):
        m=st.mean(x);half=(2.201 if len(x)==12 else 2.069)*st.stdev(x)/len(x)**.5
        return tuple(round(v,5) for v in (m,m-half,m+half))
    gains=[]
    print(phase,'N/route matches/supported',len(rows),sum(bool(r['forecast']['matched']) for r in rows),sum(r['forecast']['supported'] for r in rows))
    for j,name in enumerate(['linear','neighbors']):
        ds=[r['control']['summary']['mean'] if r['forecast']['switches'][j] else 0 for r in rows]
        changes=[(v,r['seed']) for v,r in zip(ds,rows) if r['forecast']['switches'][j]]
        print(name,'switches',len(changes),'vs frozen',ci(ds),'worst switch',min(changes,default=None),
              'vs v1',ci([v-st.mean(r['control']['v1Differences']) for v,r in zip(ds,rows)]))
        gains.append(ds)
    print('neighbor minus linear',ci([v-u for u,v in zip(*gains)]))
