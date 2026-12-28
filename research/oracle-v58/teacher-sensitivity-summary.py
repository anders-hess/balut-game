import json
from statistics import mean,variance
from pathlib import Path
D=7776**21
gains=[];solves=0
for line in Path(__file__).with_name('teacher-sensitivity-results.jsonl').read_text().splitlines():
    r=json.loads(line); levels=[];solves+=r['solves']
    for row in r['rows']:
        q=list(map(int,row['q']));lo=q[row['index']];hi=q[row['best']]
        assert hi==max(q) and hi>=lo
        levels.append((lo,hi));gains.append((hi-lo)/D)
    pairs=[[(b[j]-a[j])/D for j in (0,1)] for a,b in zip(levels[::2],levels[1::2])]
    old,new=zip(*pairs);diff=[b-a for a,b in pairs]
    print(r['seed'],r['base'],r['inc'],r['alt'],*[round(x,4) for x in (mean(old),mean(new),mean(diff),variance(old),variance(new),variance(diff))])
print('stops, improvements, unique boards, mean gain, maximum',len(gains),sum(x>0 for x in gains),solves,mean(gains),max(gains))
