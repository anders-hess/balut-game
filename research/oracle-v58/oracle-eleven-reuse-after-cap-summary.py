"""Audit exact-state reuse after an aborted Bellman evaluation."""
import json
import sys
from math import sqrt
from statistics import median, mean, stdev


def load(path):
    with open(path) as f:
        return [json.loads(line) for line in f]


cold = load('exact-category-eleven-budget-250k.jsonl')
base = load('exact-category-eleven-shared-results.jsonl')
keep = load(sys.argv[1])
times = load(sys.argv[2])
den = 7776**30
assert len(base) == len(cold) == len(keep) == len(times) == 48
common = new = lost = aborted = reused = 0
pairwise_counts = [0, 0]
for c, b, k, timing in zip(cold, base, keep, times, strict=True):
    assert c['seed'] == b['seed'] == k['seed'] == timing['seed']
    for i, (x, y, z) in enumerate(zip(c['values'], b['values'], k['values'], strict=True)):
        if 'n' in z:
            for ref in [x, y]:
                if 'n' in ref:
                    assert ref['n'] == z['n']
            common += 'n' in y
            new += 'n' not in y
            if 'n' not in y:
                print('new exact row', k['seed'], c['open'][i], c['scores'][i], int(z['n'])/den)
        else:
            assert z['limit'] == 'STATE_LIMIT'
            retained, before = k['retained'][i], k['memoBefore'][i]
            assert before < retained < before + 250000 <= 500000
            aborted += 1
            if i + 1 < len(k['values']):
                used = k['memoBefore'][i+1]
                assert used == (retained if retained + 250000 <= 500000 else 0)
                reused += used != 0
            lost += 'n' in y
            if 'n' in y:
                print('lost exact row', k['seed'], c['open'][i], c['scores'][i])
    assert k['full'] == all('n' in x for x in k['values'])
    # Until the first cap, the two modes are identical; since there is no
    # retry, the first incomplete row must also remain incomplete.
    assert b['full'] == k['full']
    if not b['full']:
        first = next(i for i, v in enumerate(b['values']) if 'n' not in v)
        assert k['values'][:first+1] == b['values'][:first+1]
    v1 = c['v1']
    for i, r in enumerate((b, k)):
        x = r['values'][v1]
        if not r['full'] and 'n' in x:
            pairwise_counts[i] += any('n' in y and int(y['n']) > int(x['n']) for y in r['values'])
    if k['full']:
        assert int(k['gain']) == max(int(x['n']) for x in k['values']) - int(k['values'][v1]['n'])
    else:
        assert k['best'] == v1 and k['gain'] == '0'
    if b['full'] != k['full'] or b['gain'] != k['gain']:
        print('coverage/gain change', k['seed'], b['full'], k['full'],
              int(b['gain'])/den, int(k['gain'])/den, c['open'][k['best']])
print('numerator parity', common, 'new/lost exact', new, lost,
      'aborted rows/reused following rows', aborted, reused)
print('incomplete roots with an exact pairwise improvement (not a certified optimum)', pairwise_counts)
for name, rows, key in [('shared', base, 'cold'), ('keep', keep, 'shared')]:
    t = [r[key] for r in times]
    print(name, 'exact', sum('n' in x for r in rows for x in r['values']),
          'complete', sum(r['full'] for r in rows), 'median ms', median(t), 'p95 sample ms', sorted(t)[45])
for ceiling in (15000, 25000, 40000, None):
    gains = []
    counts = []
    for rows, key in ((base, 'cold'), (keep, 'shared')):
        use = [r['full'] and (ceiling is None or t[key] <= ceiling) for r, t in zip(rows, times)]
        g = [int(r['gain'])/den if u else 0 for r, u in zip(rows, use)]
        gains.append(g)
        counts.append((sum(use), sum(v > 0 for v in g), mean(g)))
    delta = [y-x for x, y in zip(*gains)]
    m, h = mean(delta), 2.011741*stdev(delta)/sqrt(len(delta))
    print('deadline', ceiling, 'shared vs keep (complete, changes, BP/start)', counts,
          'paired BP delta & nominal 95%', m, (m-h, m+h))
