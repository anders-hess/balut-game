"""Summarize exact conditional regrets; intervals summarize sampled boards."""
import json, math, statistics as st, sys
data = json.load(open(sys.argv[1]))
for left in (0, 1):
    rows = [(b['prefixSeed'], d) for b in data['test'] for d in b['decisions'] if d['left'] == left]
    print('Rolls left and N:', left, len(rows))
    for label in ('firstRegret', 'policyRegret'):
        print(label, 'v1 / v2 / candidate:', [round(st.mean(d[label][i] for _, d in rows), 6) for i in range(3)])
        for k in (0, 1):
            delta = [d[label][k] - d[label][2] for _, d in rows]
            m = st.mean(delta)
            h = 2.06 * st.stdev(delta) / math.sqrt(len(delta))
            i = min(range(len(delta)), key=delta.__getitem__)
            print('BP vs', ('v1', 'v2')[k], [round(x, 6) for x in (m,m-h,m+h)],
                  'win/tie/loss:', [sum((x > 1e-11, abs(x) <= 1e-11, x < -1e-11)[j] for x in delta) for j in range(3)],
                  'worst:', rows[i][0], rows[i][1]['chosen'], round(delta[i], 6))
    print('Exact best:', [sum(d['firstRegret'][k] == 0 for _, d in rows) for k in range(3)],
          'changed vs v2:', sum(d['chosen'][1] != d['chosen'][2] for _, d in rows))
