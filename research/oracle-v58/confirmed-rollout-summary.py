import json
from pathlib import Path
from statistics import mean, stdev

rows = [json.loads(line) for line in Path(__file__).with_name("confirmed-rollout-results.jsonl").read_text().splitlines()]
assert [r["seed"] for r in rows] == list(range(955001000, 955001008))
for name in ("opening", "midgame", "both"):
    for baseline in ("v2", "v1"):
        d = [r["arms"][name]["bp"] - r["arms"][baseline]["bp"] for r in rows]
        m = mean(d)
        radius = 2.364624 * stdev(d) / len(d)**0.5
        print(name, baseline, "mean/CI", *(round(v,3) for v in (m,m-radius,m+radius)),
              "win/tie/loss",sum(x>0 for x in d),d.count(0),sum(x<0 for x in d),
              "worst",min(d),"mean downside",mean(max(0,-x) for x in d))
    print("changes", [r["arms"][name]["changes"] for r in rows])
