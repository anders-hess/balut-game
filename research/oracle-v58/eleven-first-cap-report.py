import json
import sys

def rows(path):
    return [json.loads(s) for s in open(path)]

archive = rows('oracle-eleven-reuse-after-cap-results.jsonl')
roots = rows('exact-category-eleven-budget-250k.jsonl')
retry = {r['seed']:r for r in rows(sys.argv[1])}
assert len(retry)==11 and set(retry)=={a['seed'] for a in archive if not a['full']}
den = 7776**30
for arm in ('archive','cold','warm','cold500'):
    full = exact = changes = gain = 0
    new = []
    for a,r in zip(archive,roots,strict=True):
        assert a['seed']==r['seed']
        vals = a['values'].copy()
        if not a['full'] and arm!='archive':
            t = retry[a['seed']]
            assert t['index']==next(i for i,v in enumerate(vals) if 'n' not in v)
            vals[t['index']]=t[arm]
        exact+=sum('n' in v for v in vals)
        if any('n' not in v for v in vals):
            continue
        full+=1
        ns=[int(v['n']) for v in vals]
        d=max(ns)-ns[r['v1']]
        changes+=int(d>0)
        gain+=d
        if not a['full']:
            new.append((r['seed'],r['open'][r['v1']],r['open'][ns.index(max(ns))] if d else r['open'][r['v1']],d/den))
    print(arm,dict(exact=exact,complete=full,overrides=changes,fallback=48-full,
                   gainPerStart=gain/den/48,newComplete=new))
for arm in ('cold','warm','cold500'):
    rr=[r[arm] for r in retry.values()]
    print(arm,'retry exact',sum('n' in r for r in rr),'sum worker seconds',sum(r['ms'] for r in rr)/1000)
print('first pass seconds on replayed roots',sum(r['firstMs'] for r in retry.values())/1000)
print('warm retries with nonempty memo',sum(r['warm']['before']>0 for r in retry.values()))
