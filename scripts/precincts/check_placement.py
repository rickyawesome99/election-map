"""Is a rebuilt precinct cell in the right PLACE? (2026-12-20)

`matched` in coverage.json only says a source precinct found a namesake; after a redraw the namesake can be somewhere else.
For every 2012-2015 statewide or House cell whose source differs from the committed one, compares both versions with
the state's 2016 president (VEST, placed by shape): correlation of the two-party margin, mean log error of a
precinct's share of the vote, and the share of the 2016 vote in precincts that have votes. "<<" = clearly worse.

  python3 scripts/precincts/check_placement.py            # the builders' new files against the site's (accepted) files;
                                                          # the coverage grid still against HEAD
"""
import json,numpy as np,subprocess,sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import site_files as SF
cov=json.load(open('data/precincts/coverage.json'))['states']
hc=json.loads(subprocess.check_output(['git','show','HEAD:data/precincts/coverage.json']))['states']
def cur(s,y):
    try: return json.load(open(SF.current(s,y)))['offices']   # a builder's new file first, then the site's
    except Exception: return {}
def head(s,y):
    # the site's file, written from the accepted tables (not tracked in git since 2026-12-23)
    try: return json.load(open(SF.SITE/s/f'{y}.json'))['offices']
    except Exception: return {}
def m(a): a=np.array(a,float); t=a[:,0]+a[:,1]; return np.where(t>0,(a[:,0]-a[:,1])/np.where(t>0,t,1),np.nan),a.sum(1)
def score(a,ref):
    x,w=m(a); y,rw=m(ref); k=~np.isnan(x)&~np.isnan(y)&(w>0)&(rw>0); W=rw[k];X,Y=x[k],y[k]
    X=X-np.average(X,weights=W);Y=Y-np.average(Y,weights=W)
    return np.average(X*Y,weights=W)/np.sqrt(np.average(X*X,weights=W)*np.average(Y*Y,weights=W)), np.average(np.abs(np.log(w[k]/w[k].sum()/(rw[k]/rw[k].sum()))),weights=W), rw[w>0].sum()/rw.sum()
if __name__=='__main__':
  tot=[]
  for s in sorted(cov):
    ref=cur(s,2016).get('PRES') or cur(s,2020).get('PRES')
    if not ref: continue
    for y in (2012,2013,2014,2015):
        c,h=cur(s,y),head(s,y)
        for o in ('PRES','USS','GOV','USH'):
            v=cov[s]['years'][str(y)].get(o) or {}; u=hc[s]['years'][str(y)].get(o) or {}
            if o in c and o in h and u.get('src')!=v.get('src') and len(c[o])==len(ref)==len(h[o]):
                a,b=score(h[o],ref),score(c[o],ref)
                print(f"{s} {y} {o:4} {u['src']:28} -> {v['src']:18} corr {a[0]:.3f}->{b[0]:.3f} size {a[1]:.2f}->{b[1]:.2f} cov {a[2]:.2f}->{b[2]:.2f}",'<<' if b[0]<a[0]-.01 or b[2]<a[2]-.03 else '')
