import json
import sys
from collections import Counter
from math import sqrt
from statistics import median, mean, stdev

read=lambda f:[json.loads(s) for s in open(f)]
cold=read("exact-category-eleven-budget-250k.jsonl")
warm=read(sys.argv[1])
times=read(sys.argv[2])
den=7776**30
assert len(cold)==len(warm)==len(times)==48
for i,(c,w,t) in enumerate(zip(cold,warm,times)):
    assert c["seed"]==w["seed"]==t["seed"]==4258881000+i
    for cv,wv in zip(c["values"],w["values"],strict=True):
        if "n" in cv and "n" in wv:
            assert cv["n"]==wv["n"]
    assert w["full"]==all("n" in x for x in w["values"])
    v1=c["v1"]
    if w["full"]:
        assert int(w["gain"])==max(int(x["n"]) for x in w["values"])-int(w["values"][v1]["n"])
    else:
        assert w["best"]==v1 and w["gain"]=="0"
for k,rows in [("cold",cold),("shared",warm)]:
    dt=[x[k] for x in times]
    solved=sum("n" in v for r in rows for v in r["values"])
    print(k,"exact",solved,"complete",sum(r["full"] for r in rows),
          "changed",sum(int(r["gain"])>0 for r in rows),
          "median/p95 ms",median(dt),sorted(dt)[45])
print("shared faster/slower/tied",sum(x["shared"]<x["cold"] for x in times),
      sum(x["shared"]>x["cold"] for x in times),sum(x["shared"]==x["cold"] for x in times))
print("ratios",median(x["cold"]/x["shared"] for x in times),
      [(k,median(x["cold"]/x["shared"] for x in times if x["first"]==k)) for k in ("cold","shared")])
print("Shared solved rows with memoBefore >0",
      sum(n is not None and n>0 for r in warm for n in r["memoBefore"]))
for threshold in [15000,25000,40000,None]:
    def do(rows,k):
        accept=lambda r,t:r["full"] and (threshold is None or t[k]<=threshold)
        comp=sum(accept(r,t) for r,t in zip(rows,times))
        gains=[int(r["gain"])/den if accept(r,t) else 0 for r,t in zip(rows,times)]
        return comp, sum(x>0 for x in gains),mean(gains),gains
    c,no,g,x=do(cold,"cold")
    w,yes,n,y=do(warm,"shared")
    d=[b-a for a,b in zip(x,y)]
    h=2.011741*stdev(d)/sqrt(len(d))
    print("budget",threshold,"cold",c,no,g,"shared",w,yes,n,"delta",mean(d),"95%",[mean(d)-h,mean(d)+h])
for c,w,t in zip(cold,warm,times):
    if c["gain"]!=w["gain"] or c["full"]!=w["full"]:
        print("coverage/gain change",w["seed"],c["full"],w["full"],int(c["gain"])/den,int(w["gain"])/den,t["cold"],t["shared"],
              c["open"][w["best"]] if w["full"] else None)
