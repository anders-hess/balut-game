"""Per-phase mean and within-root variance at equal rollout counts."""
import json
import statistics as st
from pathlib import Path
data=json.loads(Path(__file__).with_name('paired-cv-results.json').read_text())
for phase in ['opening','midgame']:
    rows=[r for r in data['rows'] if r['phase']==phase]
    assert len(rows)==2
    for r in rows:
        c=r['control']; m=st.mean(c); rad=2.01174*st.stdev(c)/len(c)**.5
        print(r['seed'],r['alt'],*[round(st.mean(r[k]),5) for k in ('raw','adj','control')],
              'control CI', (m-rad,m+rad),'raw/adj variance',st.variance(r['raw']),st.variance(r['adj']))
    for k in ['raw','adj']:
        vals=[st.mean(r['control'])*r[k+'Switch'] for r in rows]
        print(phase,k,'mean contrast',st.mean(st.mean(r[k]) for r in rows),
              'mean within-root variance',st.mean(st.variance(r[k]) for r in rows),
              'switches',sum(r[k+'Switch'] for r in rows),'control net',st.mean(vals),
              'control-sign agreements',sum(r[k+'Switch']==(st.mean(r['control'])>0) for r in rows))
