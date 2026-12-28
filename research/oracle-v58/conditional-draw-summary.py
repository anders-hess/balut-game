import json
from pathlib import Path
from statistics import mean, variance
from math import sqrt

rows=[json.loads(x) for x in Path(__file__).with_name('conditional-draw-results.jsonl').read_text().splitlines()]
assert len(rows)==4
for t in (24,16):
    phase=[r for r in rows if r['turns']==t]
    print(t, [(r['inc'],r['alt'],r['integrated'],r['sampled'],len(r['draws'])) for r in phase])
    for key in ('rb','matched','draws'):
        samples=[r['draws'][:12] if key=='matched' else r[key] for r in phase]
        print(key,'mean',mean(map(mean,samples)), 'within-root variance',mean(map(variance,samples)),
              'conditional SE of phase mean',sqrt(sum(variance(x)/len(x) for x in samples))/len(samples))
