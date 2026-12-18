import json
import statistics as st
from pathlib import Path
d=json.loads(Path(__file__).with_name('multiturn-fit-results.json').read_text())
for phase in ('opening','midgame','all'):
    roots=[r for r in d['results'] if phase=='all' or r['phase']==phase]
    n=len(roots)
    for i in (0,1):
        switched=[r for r in roots if r['switches'][i]]
        gains=[r['label']*r['switches'][i] for r in roots]
        def ci(v):
            m=st.mean(v);h=(2.57058 if n==6 else 2.20099)*st.stdev(v)/n**.5
            return tuple(round(x,5) for x in (m,m-h,m+h))
        print(phase,i,'switch',len(switched),'gain vs frozen',ci(gains),'vs v1',ci([g-r['v1Gain'] for r,g in zip(roots,gains)]),
              'rmse',st.mean((r['predictions'][i]-r['label'])**2 for r in roots)**.5,
              'worst switch',min(((r['label'],r['seed']) for r in switched),default=None))
    print('different decisions',sum(r['switches'][0]!=r['switches'][1] for r in roots))
