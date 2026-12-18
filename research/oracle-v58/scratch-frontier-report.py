import json,sys
from math import sqrt
from statistics import mean,variance
from scipy.stats import t
d=json.load(open(sys.argv[1]))
for phase,c in d['counts'].items():
    rows=[r for r in d['roots'] if r['phase']==phase]
    print(phase,c)
    for r in rows:
        print(r['seed'],r['kind'],r['base'],[r['actions'][j]['category'] for j in r['choices']],
              [round(mean(p[j] for p in r['control']),3) for j in r['choices']])
    for k,name in enumerate(['V2','V1','shared','flex','screen']):
        ds=[[p[r['choices'][k]] for p in r['control']] for r in rows]
        m=mean(map(mean,ds));v=[variance(x)/len(x) for x in ds]
        rad=t.ppf(.975,sum(v)**2/sum(x*x/23 for x in v))*sqrt(sum(v))/len(v) if any(v) else 0
        print(name,sum(r['choices'][k]!=r['baseIndex'] for r in rows),round(m,4),round(m-rad,4),round(m+rad,4))
    for name in ['prior','flex']:
        def mse(r):
            b=r['baseIndex']
            return mean((r[name][j]-r[name][b]-mean(p[j] for p in r['control']))**2
                        for j in range(len(r['actions'])) if j!=b)
        print(name,'card-balanced contrast RMSE',sqrt(mean(map(mse,rows))))
