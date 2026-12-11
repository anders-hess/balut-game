"""Fit exact hold contrasts after category maximization and dice integration."""
import json
import sys
from pathlib import Path
import numpy as np
from scipy.optimize import least_squares
from scipy.sparse import csr_matrix

DEN = 7776**13
def load(split):
    rows = json.loads((Path(sys.argv[1]) / (split + '.json')).read_text())
    for r in rows:
        weights = r.pop('weights')
        data, indices, offsets = [], [], [0]
        for hold in weights:
            for j, n in hold:
                indices.append(j)
                data.append(n / 7776)
            offsets.append(len(data))
        r['P'] = csr_matrix((data, indices, offsets), shape=(len(weights), 252))
        r['F'] = np.array(r.pop('feats'))
        r['C'] = np.array(r.pop('choices'))
        r['q'] = list(map(int, r['q']))
    return rows

def values(row, w, deriv=False):
    x = row['F'][:, :len(w)]
    choices = row['C']
    scores = (x @ w)[choices]
    selected = choices[np.arange(252), scores.argmax(axis=1)]
    return row['P'] @ (x[selected] if deriv else (x @ w)[selected])

def fit(rows, dim):
    def calc(w, jac=False):
        pieces = []
        for r in rows:
            v = values(r,w,jac)
            contrast = v-v[r['ref']]
            if not jac:
                contrast -= [(q-r['q'][r['ref']])/r.get('denominator',DEN) for q in r['q']]
            pieces.append(contrast / np.sqrt(len(v)/r.get('weight',1)))
        pieces.append(0.1*(np.eye(dim) if jac else w))
        return np.concatenate(pieces)
    w = np.zeros(dim)
    w[:3] = [1,1,0.1]
    return least_squares(calc,w,jac=lambda a:calc(a,True),max_nfev=150).x

def evaluate(rows,w,margin):
    records = []
    for r in rows:
        v = values(r,w)
        ref = r['ref']
        pick = int(v.argmax())
        if v[pick]-v[ref] <= 1e-12 or v[pick]-v[ref] < margin:
            pick = ref
        q = r['q']
        records.append(dict(seed=r['seed'],base=r['holds'][ref],pick=r['holds'][pick],
                            regret=str(max(q)-q[pick]),gain=str(q[pick]-q[ref])))
    return records

if __name__ == '__main__':
    train, dev = load('train'), load('dev')
    models = []
    for dim in (3,31):
        w = fit(train,dim)
        margins = (0,0.05,0.10)
        margin = max(margins,key=lambda m:sum(int(z['gain']) for z in evaluate(dev,w,m)))
        models.append((w,margin))
    test = load('test')
    out = dict(denominator=str(DEN),eligible=list(map(len,(train,dev,test))),models=[])
    for w,margin in models:
        rows = evaluate(test,w,margin)
        out['models'].append(dict(weights=w.tolist(),margin=margin,rows=rows))
    print(json.dumps(out,separators=(',',':')))
