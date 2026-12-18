import json
import statistics as st
from pathlib import Path

here = Path(__file__).resolve().parent
plan = json.loads((here/'paired-gate-plan.json').read_text())
rows = [json.loads(line) for line in (here/'paired-gate-results.jsonl').read_text().splitlines()]
assert [r['seed'] for r in rows] == [r['seed'] for r in plan['rows']]
for phase in ['opening', 'midgame']:
    group = [r for r in rows if r['phase']==phase]
    mean = [st.mean(r['control']) for r in group]
    gated = [m if r['accept'] else 0 for r,m in zip(group,mean)]
    n = len(group)
    for label, effects in [('always',mean), ('gate',gated)]:
        avg = st.mean(effects)
        half = {2:12.7062, 3:4.3027, 4:3.18245}[n]*st.stdev(effects)/n**.5
        print(phase,label,n,avg,(avg-half,avg+half))
    for r,m in zip(group,mean):
        half = 2.01174*st.stdev(r['control'])/len(r['control'])**.5
        print(r['seed'],r['accept'],r['lower'],m,(m-half,m+half))
