"""Intervals treat independent selected boards as the sampling units."""
import json
import statistics as st
from pathlib import Path
p=Path(__file__).with_name('bootstrapped-control.json')
data=json.loads(p.read_text())
for phase in ['opening','midgame','all']:
    roots=[r for r in data['roots'] if phase=='all' or r['phase']==phase]
    def ci(v):
        m=st.mean(v); h=(2.57058 if len(v)==6 else 2.20099)*st.stdev(v)/len(v)**.5
        return tuple(round(x,5) for x in (m,m-h,m+h))
    effects=[]
    for j,name in enumerate(['immediate','bootstrap']):
        deltas=[st.mean(r['control']['differences']) for r in roots]
        use=[r['forecast']['switches'][j] for r in roots]
        gains=[x*y for x,y in zip(deltas,use)]
        effects.append(gains)
        vs1=[g-st.mean(r['control']['v1Differences']) for r,g in zip(roots,gains)]
        print(phase,name,'changes',sum(use),'vs frozen',ci(gains),'vs v1',ci(vs1),
              'RMSE',st.mean((r['forecast'][name]-x)**2 for r,x in zip(roots,deltas))**.5,
              'worst switch',min(((g,r['seed']) for g,r,a in zip(gains,roots,use) if a),default=None))
    print('direct bootstrap - immediate',ci([b-a for a,b in zip(*effects)]))
