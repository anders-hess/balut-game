"""Run from this directory. Each incomplete root has one fixed retry per arm."""
import concurrent.futures
import json
import pathlib
import selectors
import subprocess
import sys
import time

out = pathlib.Path(sys.argv[1]).resolve()
def load(path):
    return [json.loads(line) for line in pathlib.Path(path).read_text().splitlines()]

archive = {r['seed']: r for r in load('oracle-eleven-reuse-after-cap-results.jsonl')}
roots = {r['seed']: r for r in load('exact-category-eleven-budget-250k.jsonl')}
inputs = load(out / 'inputs')
assert len(archive) == 48 and len(inputs) == 11
assert [r['seed'] for r in inputs] == [s for s in archive if not archive[s]['full']]
den = 7776**30

def value(row):
    if row.get('status') == 'STATE_LIMIT':
        return {'limit': 'STATE_LIMIT'}
    q = row['exact']
    assert q['status'] == 'EXACT_INTEGER' and q['remaining'] == 10
    assert int(q['beforeRollDenominator']) == den
    return {'n': q['beforeRollNumerator']}

def run_cards(mode, cards):
    rows = []
    with subprocess.Popen([out/'batch', mode], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                          text=True) as p, selectors.DefaultSelector() as sel:
        sel.register(p.stdout, selectors.EVENT_READ)
        try:
            for card in cards:
                start = time.monotonic()
                p.stdin.write(card+'\n')
                p.stdin.flush()
                if not sel.select(90):
                    raise TimeoutError('row exceeded fixed 90 s safety stop')
                row = json.loads(p.stdout.readline())
                row['ms'] = round(1000*(time.monotonic()-start))
                rows.append(row)
            p.stdin.close()
            assert p.wait(timeout=5) == 0
        finally:
            if p.poll() is None:
                p.kill()
    return rows

def measure(task):
    seed, cards = task['seed'], task['cards']
    orig = archive[seed]
    j = next(i for i,v in enumerate(orig['values']) if 'limit' in v)
    shared = run_cards('shared-keep-completed', cards+[cards[j]])
    assert list(map(value, shared[:-1])) == orig['values']
    assert [r['memoBefore'] for r in shared[:-1]] == orig['memoBefore']
    cold, = run_cards('cold', [cards[j]])
    assert value(cold) == roots[seed]['values'][j]
    cmd = [out/'single', *cards[j].split()[:-1], '1','2','3','4','5','2','500000']
    start = time.monotonic()
    check = subprocess.run(cmd, capture_output=True, text=True, timeout=90)
    elapsed = round(1000*(time.monotonic()-start))
    if check.returncode:
        assert 'EXACT_RESOURCE_LIMIT_NO_FALLBACK' in check.stderr, check.stderr
        diagnostic = {'limit':'STATE_LIMIT'}
    else:
        diagnostic = value({'exact':json.loads(check.stdout)})
    for r in [cold, shared[-1]]:
        if 'n' in value(r) and 'n' in diagnostic:
            assert diagnostic == value(r)
    def evidence(r):
        # Legacy cold mode emits only a status for capped rows. It is
        # launched with one row in a fresh process, so its initial memo is empty.
        if r is cold and r.get('status') == 'STATE_LIMIT':
            return dict(value(r), before=0, cleared=True, ms=r['ms'])
        return dict(value(r), before=r['memoBefore'], cleared=r['cleared'], ms=r['ms'])
    result = dict(seed=seed, index=j, firstMs=sum(r['ms'] for r in shared[:-1]),
                  cold=evidence(cold), warm=evidence(shared[-1]), cold500=dict(diagnostic,ms=elapsed))
    (out/f'{seed}.json').write_text(json.dumps(result)+'\n')
    return result

workers = int(sys.argv[2]) if len(sys.argv)>2 else 4
assert 1<=workers<=8
with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
    for result in pool.map(measure, inputs):
        print(json.dumps(result),flush=True)
