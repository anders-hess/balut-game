"""Freeze both fits before generating blind reference values."""
import json
from pathlib import Path
import runpy
import sys
import numpy as np
from scipy.stats import t

policy = runpy.run_path('distill-hold-fit.py')
tmp = Path(sys.argv[1])
den = 7776**22
archive = json.loads(Path('exact-hold-distillation-results.json').read_text())['models'][1]
assert len(archive['weights']) == 31 and archive['margin'] == .05

def train(first, second, first_den):
    n = len(first) + len(second)
    for group, denominator in [(first, first_den), (second, den)]:
        for r in group:
            r.update(weight=n/(2*len(group)), denominator=denominator)
    return policy['fit'](first + second,31).tolist()

if sys.argv[2] == 'fit':
    five, eight, matched = [policy['load'](k) for k in ('mixedFive','mixedEight','matched')]
    assert len(five) == len(matched) == 84
    assert np.array_equal(policy['fit'](five,31), archive['weights'])
    weights = dict(frozen=archive['weights'], mixed=train(five,eight,7776**13),
                   eightOnly=train(matched,eight,den))
    (tmp/'fits.json').write_text(json.dumps(dict(weights=weights,
        trainCounts=[len(five),len(eight),len(matched)],lastMatched=matched[-1]['seed'])))
else:
    out = json.loads((tmp/'fits.json').read_text())
    test = policy['load']('blind')
    out.update(eligible=len(test),screened=64,denominator=str(den),models={})
    for name,w in out['weights'].items():
        out['models'][name] = policy['evaluate'](test,np.array(w),.05)
    gains = {k:np.array([int(r['gain'])/den for r in rows]) for k,rows in out['models'].items()}
    gains['v1'] = np.zeros(len(test))
    def stats(x):
        radius=t.ppf(.975,len(x)-1)*x.std(ddof=1)/np.sqrt(len(x))
        return [float(x.mean()),float(x.mean()-radius),float(x.mean()+radius)]
    out['paired'] = {a+'-'+b:stats(gains[a]-gains[b]) for a,b in [
        ('frozen','v1'),('mixed','v1'),('eightOnly','v1'),('mixed','frozen'),('mixed','eightOnly')]}
    print(json.dumps(out,separators=(',',':')))
