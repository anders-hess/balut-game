import json
from statistics import median
import sys

def load(file):
    return [json.loads(l) for l in open(file)]

d = 7776**30
rows = load(sys.argv[1])
assert len(rows) == 48
print("exact numerator rows evaluated:",sum(sum(b['exact'] is not None for b in r['bounds']) for r in rows))
for tag,file in [(250,None),(100,"exact-category-eleven-budget-100k.jsonl"),(25,"exact-category-eleven-cohort-results.jsonl")]:
    base = load(file) if file else None
    counts=[0]*5 # full / structural certified extra / extra full relaxation / strict better / partial exact pair better
    margins=[]
    for i,r in enumerate(rows):
        if base:
            assert base[i]['seed']==r['seed']
        ex=[(b['exact'] if base is None else base[i]['values'][j].get('n')) for j,b in enumerate(r['bounds'])]
        for j,n in enumerate(ex):
            if n is not None:
                assert int(r['bounds'][j]['floor'])<=int(n)<=int(r['bounds'][j]['upper'])
        if all(x is not None for x in ex):
            counts[0]+=1
            continue
        lo=[int(n or r['bounds'][j]['floor']) for j,n in enumerate(ex)]
        cap=lambda key:[int(n or r['bounds'][j][key]) for j,n in enumerate(ex)]
        cert=lambda hi:[j for j,x in enumerate(lo) if all(j==k or x>=y for k,y in enumerate(hi))]
        structural=cap('maxBP')
        optimistic=cap('upper')
        a=cert(structural)
        b=cert(optimistic)
        counts[1]+=bool(a)
        counts[2]+=bool(b)
        v1=r['v1']
        counts[3]+=any(lo[j]>optimistic[v1] for j in b if j!=v1)
        pair=[j for j,n in enumerate(ex) if n is not None and ex[v1] is not None and int(n)>int(ex[v1])]
        counts[4]+=bool(pair)
        margins.append(((max(structural[j] for j,n in enumerate(ex) if n is None)-max(lo))/d,
                        (max(optimistic[j] for j,n in enumerate(ex) if n is None)-max(lo))/d))
        if pair:
            print("  exact pair-only",tag,r['seed'],[(r['options'][j],(int(ex[j])-int(ex[v1]))/d) for j in pair])
    print("cap",tag,"counts",counts,
          "structural/cdf median unresolved gaps",*[median(m[j] for m in margins) for j in [0,1]],
          "smallest cdf gap",min(m[1] for m in margins))
