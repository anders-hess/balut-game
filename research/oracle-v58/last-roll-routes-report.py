"""Summarize paired challenger-minus-reference paths by independent game root."""
import json
import statistics as st
import sys

data = json.load(open(sys.argv[1]))
for phase, counts in data['counts'].items():
    print(phase, counts)
    rows = [r for r in data['rows'] if r['phase'] == phase]
    means = [st.mean(r['control']) for r in rows]
    # Fixed design selects four distinct games per phase. Nominal t(3).
    assert len(means) == 4
    mean = st.mean(means)
    radius = 3.182446 * st.stdev(means) / 2
    print('screen / control / nominal root interval', st.mean(st.mean(r['screen']) for r in rows),
          mean, (mean-radius, mean+radius))
    for r, effect in zip(rows, means):
        print(r['seed'], r['route'], r['p']['currentDice'], r['base'], r['alt'], effect)
