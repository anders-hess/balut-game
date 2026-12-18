import json
import statistics as st
from pathlib import Path
from scipy.stats import t

here=Path(__file__).resolve().parent
plan=json.loads((here/'route-transfer-plan.json').read_text())
obs=[json.loads(l) for l in (here/'route-transfer-results.jsonl').read_text().splitlines()]
for r,o in zip(plan['rows'],obs,strict=True):
    assert r['seed']==o['seed'] and len(o['values'])==plan['cfg']['n']
    r['values']=o['values']
    r['m']=st.mean(o['values'])
for phase,c in plan['counts'].items():
    print(phase,c['seen'],c['eligible'],c['changed'])
    for policy in ['gate','always','gate-minus-always']:
        net=0; terms=[];switches=0;loss=[]
        for cell,size in plan['sizes'].items():
            if not cell.startswith(phase+'/'):continue
            rr=[r for r in plan['rows'] if r['cell']==cell];n=len(rr)
            accepted=rr[0]['accept']
            mult={'gate':int(accepted),'always':1,'gate-minus-always':int(accepted)-1}[policy]
            if not mult:continue
            weight=size/c['seen'];ms=[mult*r['m'] for r in rr];net+=weight*st.mean(ms)
            switches+=size;loss.extend((m,r['seed']) for m,r in zip(ms,rr))
            if n>1:terms.append((weight**2*st.variance(ms)/n,n-1))
            else:
                assert size==1
                v=rr[0]['values'];terms.append((weight**2*st.variance(v)/len(v),len(v)-1))
        var=sum(v for v,_ in terms)
        df=var**2/sum(v*v/k for v,k in terms) if var else 1
        half=t.ppf(.975,df)*var**.5
        print(policy,switches,net,(net-half,net+half),'min',min(loss,default=None))
    for cell,size in plan['sizes'].items():
        if cell.startswith(phase+'/'):
            rr=[r for r in plan['rows'] if r['cell']==cell]
            print(cell,size,len(rr),[round(r['m'],4) for r in rr])
