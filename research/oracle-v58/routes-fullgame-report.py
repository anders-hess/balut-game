"""Paired effects on expected final Big Points, one row per fresh game."""
import gzip
import json
import statistics
import sys

with gzip.open(sys.argv[1], 'rt') as source:
    games = [json.loads(line) for line in source]
assert [g['seed'] for g in games] == list(range(943301000, 943302024))
den = 7776**21
for arm, label in enumerate(('baseline', 'opening', 'midgame', 'combined')):
    arms = [g['arms'][arm] for g in games]
    print(label, 'games with changes', sum(any(a['changes']) for a in arms),
          'phase counts (changes/eligible)',
          [(sum(a['changes'][k] for a in arms), sum(a['eligible'][k] for a in arms)) for k in (0, 1)])
for arm, ref in [(1, 0), (2, 0), (3, 0), (3, 1), (3, 2)]:
    diff = [(int(g['arms'][arm]['n'])-int(g['arms'][ref]['n']))/den for g in games]
    m = statistics.mean(diff)
    half = 1.9623 * statistics.stdev(diff) / len(diff)**0.5
    print(arm, 'minus', ref, 'mean/CI', m, m-half, m+half, 'better/equal/worse',
          sum(x>0 for x in diff), diff.count(0), sum(x<0 for x in diff),
          'worst/seed', min(diff), games[diff.index(min(diff))]['seed'])
