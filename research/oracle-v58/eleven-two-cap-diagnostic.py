"""Exploratory: solve both missing successors on every root with exactly two caps."""
import concurrent.futures
import json
from pathlib import Path
import subprocess
import sys
import time

def rows(path):
    return {r['seed']:r for r in map(json.loads,Path(path).read_text().splitlines())}

out = Path(sys.argv[1]).resolve()
archive = rows('oracle-eleven-reuse-after-cap-results.jsonl')
work = []
for seed,x in rows(out/'inputs').items():
    missing = [i for i,v in enumerate(archive[seed]['values']) if 'n' not in v]
    if len(missing)==2:
        work.append((seed, *missing, x['cards'][missing[1]]))
assert len(work)==5

def measure(task):
    seed, first, second, card = task
    cmd = [out/'single', *card.split()[:-1], '1','2','3','4','5','2','500000']
    start = time.monotonic()
    p = subprocess.run(cmd, capture_output=True, text=True, timeout=90)
    t = round((time.monotonic()-start)*1000)
    if p.returncode:
        assert p.returncode==3 and p.stderr.strip()=='EXACT_RESOURCE_LIMIT_NO_FALLBACK', p.stderr
        return dict(seed=seed,first=first,second=second,secondValue={'limit':'STATE_LIMIT'},ms=t)
    q = json.loads(p.stdout)
    assert q['status']=='EXACT_INTEGER' and q['remaining']==10
    assert int(q['beforeRollDenominator'])==7776**30
    return dict(seed=seed,first=first,second=second,secondValue={'n':q['beforeRollNumerator']},ms=t)

with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    for r in pool.map(measure,work):
        print(json.dumps(r),flush=True)
