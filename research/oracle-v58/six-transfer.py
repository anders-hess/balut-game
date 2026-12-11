"""Apply the archived fits through the original evaluation function."""
import json
from pathlib import Path
import runpy
import sys
import numpy as np

policy = runpy.run_path('distill-hold-fit.py')
rows = policy['load']('six')
archive = json.loads(Path('exact-hold-distillation-results.json').read_text())
out = dict(first=3990000000, screened=128, eligible=len(rows),
           coldCheckSeed=rows[0]['seed'], denominator=str(7776**16), models=[])
for model in archive['models']:
    weights = np.array(model['weights'])
    records = policy['evaluate'](rows,weights,model['margin'])
    for row,record in zip(rows,records):
        record['dice'] = row['dice']
        record['baseNumerator'] = str(row['q'][row['ref']])
    out['models'].append(dict(weights=model['weights'],margin=model['margin'],rows=records))
print(json.dumps(out,separators=(',',':')))
