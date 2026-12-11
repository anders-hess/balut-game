"""Summarize exact conditional regret and sampling variation across game seeds."""
import json
import sys
import numpy as np
from scipy.stats import t

data = json.load(open(sys.argv[1]))
den = int(data['denominator'])
print('Eligible roots:', data['eligible'])
gains = []
for model in data['models']:
    rows = model['rows']
    gain = np.array([int(r['gain'])/den for r in rows])
    regret = np.array([int(r['regret'])/den for r in rows])
    changed = np.array([r['pick'] != r['base'] for r in rows])
    assert np.all(regret >= 0) and np.all(gain[~changed] == 0)
    worst = rows[gain.argmin()]
    best = rows[gain.argmax()]
    print('best change, seed:', gain.max(), best['seed'])
    gains.append(gain)
    print('dimensions, margin, baseline regret, policy regret, changes, wins, losses, worst, seed:',
          len(model['weights']), model['margin'], (regret+gain).mean(), regret.mean(),
          changed.sum(), (gain>0).sum(), (gain<0).sum(), gain.min(), worst['seed'])
assert [r['seed'] for r in data['models'][0]['rows']] == [r['seed'] for r in data['models'][1]['rows']]
for delta in [*gains, gains[1]-gains[0]]:
    radius = t.ppf(.975,len(delta)-1)*delta.std(ddof=1)/np.sqrt(len(delta))
    print('paired mean and nominal 95% interval:', delta.mean(), delta.mean()-radius, delta.mean()+radius)
