import gzip
import json
import statistics as st
from pathlib import Path
p=Path(__file__).with_name('frozen-scoring-holds-results.json.gz')
data=json.loads(gzip.decompress(p.read_bytes()))
den=7776**22
rows=data['rows']
assert [r['prefixSeed'] for r in rows]==list(range(944302000,944302064))
print('fit + validation seed count',len(data['training']), 'eligible validation',data['validationN'])
print('validation mean BP', [(m,int(g)/den/data['validationN']) for m,g in zip(data['margins'],data['validationGains'])])
print('margin',data['margin'],'eligible',sum(not r.get('early') for r in rows))
for policy in ['chosen','best','ref1','shadow']:
    gains=[];switches=0;worst=None
    for r in rows:
        if r.get('early'):
            gains.append(0)
            continue
        b=r['base'];j=r[policy];a=r['actions']
        d=(int(a[j][1])-int(a[b][1]))/den
        switches += j!=b
        gains.append(d)
        if worst is None or d<worst[0]: worst=(d,r['prefixSeed'],a[b][0],a[j][0])
    m=st.mean(gains);rad=1.99834*st.stdev(gains)/len(rows)**.5
    print(policy,m,(m-rad,m+rad),'switches/wins/ties/losses',switches,sum(x>0 for x in gains),gains.count(0),sum(x<0 for x in gains),'worst',worst,'max',max(gains))
