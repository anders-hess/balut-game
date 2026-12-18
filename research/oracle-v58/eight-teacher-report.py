import gzip
import json
import statistics as st
from pathlib import Path

data = json.loads(gzip.decompress(Path(__file__).with_name('eight-teacher-results.json.gz').read_bytes()))
den = int(data['denominator'])
for block in ('training', 'test'):
    rows = data[block]
    print(block, 'roots/unique labels', len(rows), sum(len(r['labels']) for r in rows))
    print('distinct open-field masks', len({tuple(k for k,v in r['card'].items() if None in v) for r in rows}))
for left in (0, 1):
    obs = [(r['prefixSeed'], d) for r in data['test'] for d in r['decisions'] if d['left']==left]
    print('rolls left',left,'observations',len(obs))
    for field in ('firstRegret', 'policyRegret'):
        print(field, [st.mean(d[field][j] for _,d in obs) for j in range(3)])
    print('exact first choices', [sum(d['firstRegret'][j]==0 for _,d in obs) for j in range(3)])
    for j in (0,1):
        changes = [(s,d) for s,d in obs if d['chosen'][2]!=d['chosen'][j]]
        gain = [d['firstRegret'][j]-d['firstRegret'][2] for _,d in changes]
        print('vs reference',j,'changed/better/tied/worse',len(changes),sum(x>0 for x in gain),gain.count(0),sum(x<0 for x in gain))
        print('worst changed first choice',min(zip(gain,[s for s,_ in changes]), default=None))
        diff=[d['policyRegret'][j]-d['policyRegret'][2] for _,d in obs]
        m=st.mean(diff);half=2.05*st.stdev(diff)/len(diff)**.5
        print('policy gain, approx 95%',m,(m-half,m+half))
    print('mean within-root pairwise concordance / BP contrast MAE',st.mean(d['right']/d['pairs'] for _,d in obs),st.mean(d['error']/d['pairs'] for _,d in obs))

# Independent ordered-draw reconstruction on the first reached one-roll root.
from itertools import product
root = next(r for r in data['test'] if any(d['left']==1 for d in r['decisions']))
d = next(d for d in root['decisions'] if d['left']==1)
q = dict(root['labels'])
def score(c, dice):
    if c in ['fours','fives','sixes']:
        face = {'fours':4,'fives':5,'sixes':6}[c]
        return face*dice.count(face)
    if c=='choice': return sum(dice)
    if c=='straight': return {(1,2,3,4,5):15,(2,3,4,5,6):20}.get(tuple(sorted(dice)),0)
    if c=='balut': return sum(dice)+20 if len(set(dice))==1 else 0
    assert c=='fullHouse'
    return sum(dice) if sorted(dice.count(x) for x in set(dice))==[2,3] else 0
fields = [c for c,v in root['card'].items() if None in v]
for name, value, _ in d['actions']:
    if name.startswith('hold/'):
        held = tuple(map(int,name[5:]))
        total = sum(max(int(q[f'{c}/{score(c,held+draw)}']) for c in fields)
                    for draw in product(range(1,7),repeat=5-len(held))) * 6**len(held)
    else:
        total = int(q[f"{name}/{score(name,d['dice'])}"])*7776
    assert total==int(value)
print('Ordered exact action checks',root['prefixSeed'],len(d['actions']))
