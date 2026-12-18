"""One independent start per observation. Positive differences favor the challenger."""
import json
import statistics as st
from pathlib import Path
data=json.loads(Path(__file__).with_name('early-mid-headroom-results.json').read_text())
assert [r['seed'] for r in data['rows']]==list(range(944601000,944601012))
for phase in ['opening','midgame']:
    starts=[r for r in data['rows'] if r['phase']==phase]
    rows=[r for r in starts if 'control' in r]
    gains=[];locked=[];material=confirmed=0
    for r in rows:
        assert len(r['control'])==24
        m=st.mean(r['control']);rad=2.06866*st.stdev(r['control'])/24**.5
        locked.append(m);gains.append(m if r['propose'] else 0)
        material+=m>.05;confirmed+=m-rad>.05
        print(phase,r['seed'],r['actions'][r['base']],r['actions'][r['alt']],
              r['means'][r['alt']],r['propose'],m,(m-rad,m+rad))
    gains += [0]*(len(starts)-len(rows))
    avg=st.mean(gains);half=2.57058*st.stdev(gains)/6**.5
    print(phase,'eligible/starts',len(rows),len(starts),'actions',sum(len(r['actions']) for r in rows),
          'proposed',sum(r['propose'] for r in rows),'net/CI',avg,(avg-half,avg+half),
          'all alternatives mean',st.mean(locked),'material/confirmed',material,confirmed,
          'worst alt/implemented',min(locked),min(gains))
