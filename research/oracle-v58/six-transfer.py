"""Apply the archived fits through the original evaluation function."""
import json
from pathlib import Path
import runpy
import sys
import numpy as np

policy = runpy.run_path('distill-hold-fit.py')
eight = sys.argv[2:] == ['eight']
rows = policy['load']('eight' if eight else 'six')
archive = json.loads(Path('exact-hold-distillation-results.json').read_text())
out = dict(first=4100000000 if eight else 3990000000, screened=64 if eight else 128, eligible=len(rows),
           coldCheckSeed=rows[0]['seed'], denominator=str(7776**(22 if eight else 16)), models=[])
for model in archive['models']:
    weights = np.array(model['weights'])
    records = policy['evaluate'](rows,weights,model['margin'])
    for row,record in zip(rows,records):
        record['dice'] = row['dice']
        record['baseNumerator'] = str(row['q'][row['ref']])
    out['models'].append(dict(weights=model['weights'],margin=model['margin'],rows=records))
print(json.dumps(out,separators=(',',':')))
