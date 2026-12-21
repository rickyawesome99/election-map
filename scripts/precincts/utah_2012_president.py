#!/usr/bin/env python3
"""Utah 2012 president by precinct from the county clerks' canvass documents → UT.official.parquet (president rows replaced).

  python3 scripts/precincts/utah_2012_president.py

Sources: raw/official/ut/2012/ (every county's Statement of Votes Cast, read from the copies in OpenElections' source archive) and the
Lieutenant Governor's canvass workbook ut/c12.xls, whose county totals every county is checked against. Counties that only exist as a
scan (Carbon, Emery, Juab, Kane, Millard, San Juan, Tooele) were read by eye into ut_2012_scans.json. Votes a document does not place
(write-ins, a few minor-party votes) go on a COUNTY FLOATING line, so each county equals the canvass.
"""
import collections
import csv
import glob
import json
import re
import subprocess
from pathlib import Path

import pandas as pd

from split_official import COLS, county_fips

R='data-entry/precincts/raw/official/ut/2012/'
x=pd.read_excel('data-entry/precincts/raw/official/ut/c12.xls',sheet_name='President',header=None)
T={str(r[0]).strip():dict(zip(('STEIN','LARIVA','ROMNEY','OBAMA','JOHNSON','GOODE','ANDERSON'),[int(v) if v==v else 0 for v in r[4:11]])) for r in x.values.tolist() if str(r[0]).strip() and str(r[4]).replace('.','').isdigit()}
def sur(n):
    u=re.sub('[^A-Z]','',n.upper())
    for k in ('STEIN','LARIVA','ROMNEY','OBAMA','JOHNSON','GOODE','ANDE'):
        if k in u: return 'ANDERSON' if k=='ANDE' else k
out={}
def gems(c,rows):
    d=collections.defaultdict(list)
    for r in rows:
        r=[str(z).strip().strip('"').strip() for z in r]
        if len(r)>9 and re.search('PRESIDENT',r[3].upper()) and sur(r[6]):
            d[r[2],sur(r[6])].append(int(float(r[9] or 0)))
    o=collections.defaultdict(dict)
    for (p,k),v in d.items():
        o[p][k]=v[-1] if len(v)>4 or v[-1]*2==sum(v) else sum(v)
    out[c]=o
for f,c in (('Morgan SOVC.txt','Morgan'),('Rich General SOVC.txt','Rich'),('Sevier SOVC.txt','Sevier'),('Wayne SOVC.txt','Wayne'),('Weber SOVC.txt','Weber'),('Washington SOVC results.txt','Washington'),('Sanpete SOVC-1.txt','Sanpete'),('Box Elder Statement of Votes Cast.txt','Box Elder'),('Garfield County Statement of Votes Cast.txt','Garfield')):
    gems(c,csv.reader(open(R+f,encoding='latin-1'),skipinitialspace=True))
for f,c in (('Grand County SOVC.xlsx','Grand'),('Utah SOVC.xlsx','Utah'),('summit_sovc.xlsx','Summit')):
    gems(c,pd.read_excel(R+f,header=None).fillna('').values.tolist())
# text statements: precinct line, then Polling/Early/.../Total
def sovc(c,f):
    t=subprocess.run(['pdftotext','-layout',R+f,'-'],capture_output=True,text=True).stdout
    o=collections.defaultdict(dict)
    p=None
    for pg in t.split('\f'):
        if not re.search('PRESIDENT',pg.upper()): continue
        L=[l for l in pg.split('\n') if l.strip()]
        i=next((i for i,l in enumerate(L) if re.match(r'\s*Jurisdiction Wide\s*$',l) or re.match(r'\s*(Polling|Early|Absentee.*|Total)\s+\d',l)),None)
        if i is None: continue
        if re.match(r'\s*Jurisdiction Wide',L[i]): p=None
        head=L[next(j for j,l in enumerate(L) if 'PRESIDENT' in l.upper())+1:i]
        cols=[]  # surname position order
        for h in head:
            for m in re.finditer(r'STEIN|LA ?RIVA|GLORIA LA\b|ROMNEY|OBAMA|JOHNSON|GOODE|ANDERSON',h.upper()): cols.append((m.start(),sur(m[0]) or 'LARIVA'))
        cols=[k for _,k in sorted(cols)]
        cols=list(dict.fromkeys(cols)) 
        for l in L[i:]:
            m=re.match(r'\s+Total\s+(.*)',l)
            if m and p:
                v=re.findall(r'(\d+)\s+(?:[\d.]+%|-)',m[1])
                if len(v)>=len(cols): o[p].update({k:int(z) for k,z in zip(cols,v)})
                else: print('  short',c,p,l)
            elif re.match(r'\s*Total\s*$',l): p='Total'
            elif not re.match(r'\s*(Polling|Early|Absentee|Provisional|Paper|Total|Election|Jurisdiction)',l) and re.match(r'\s{0,6}\S',l) and not re.search(r'\d+\.\d\d%',l): p=l.strip()
    o.pop('Total',None); out[c]=o
sovc('Beaver','Beaver SOVC REPORT.pdf'); sovc('Cache','Cache SOVC Report.pdf'); sovc('Daggett','DaggettSOVC REPORT.pdf'); sovc('Piute','Piute SOVC REPORT.pdf'); sovc('Uintah','Uintah SOVC REPORT.pdf')
def grid(c,f,sheet,hr,pc,tc,total):
    d=pd.read_excel(R+f,sheet_name=sheet,header=None); o=collections.defaultdict(dict)
    for j in range(d.shape[1]):
        k=sur(str(d.iat[hr,j]))
        if not k or any(k in v for v in o.values()): continue
        p=None
        for i in range(hr+1,len(d)):
            if pc is not None and str(d.iat[i,pc])!='nan': p=str(d.iat[i,pc]).strip()
            if str(d.iat[i,tc]).strip()==total: o[p][k]=int(d.iat[i,j]) if str(d.iat[i,j]).replace('.','').isdigit() else 0
    out[c]=o
grid('Davis','Davis SOVC_G2012.xlsx',0,1,0,1,'Total')
d=pd.read_excel(R+'Duchesne Statement of votes cast .xlsx',header=None); o=out['Duchesne']=collections.defaultdict(dict); p=None
for i in range(len(d)):
    if str(d.iat[i,1]).startswith('Reg'): p=str(d.iat[i,0]).strip(); hd={sur(str(d.iat[i,j])):j for j in range(12,32) if sur(str(d.iat[i,j]))} or hd
    if str(d.iat[i,0]).strip()=='Total' and p: o[p]={k:int(d.iat[i,j]) for k,j in hd.items() if str(d.iat[i,j])!='nan'}
grid('Salt Lake','Salt Lake SOVC_112112.xlsx','PRESIDENT OF THE UNITED STATES',7,1,2,'Total')
o=out['Wasatch']=collections.defaultdict(dict)
for f in sorted(glob.glob(R+'wasatch/*.pdf')):
    t=subprocess.run(['pdftotext','-layout',f,'-'],capture_output=True,text=True).stdout
    p=re.search(r'Summary For (.*?), All',t)[1]; left='\n'.join(l[:75] for l in t.split('\n')); b=left[left.index('PRESIDENT'):].split('US SENATE')[0]
    for l in b.split('\n'):
        k=sur(l[:30]) if re.search(r'\d+\s+[\d.]+%',l) else None
        if k: o[p][k]=int(re.search(r'(\d+)\s+[\d.]+%',l)[1])
def tidy():
    for o in out.values():
        for p in [p for p in o if p is None or re.search(r'TOTAL|JURISDICTION|COUNTY WIDE',str(p).upper())]: del o[p]
        for p,v in list(o.items()):
            if len(o)>2 and sum(v.values())*2==sum(sum(z.values()) for z in o.values()) and sum(v.values()): del o[p]
tidy()
t=subprocess.run(['pdftotext','-layout',R+'Iron Results by Precinct General.pdf','-'],capture_output=True,text=True).stdout
o=out['Iron']={}
for pg in t.split('\f')[3:]:  # one summary per precinct; "I" is a 1 the scan's text layer misread
    n=re.search(r'For (.*?), All Counters',pg); r=re.search(r'Romney\s+\S{2,4}\s+([\dI]+)',pg); d=re.search(r'Obama\s+\S{2,4}\s+(\d+)',pg)
    if n and (r or d): o[n[1].replace(' NO ',' North ').replace(' SO ',' South ').replace(' Vly ',' Valley ')]={'ROMNEY':int(r[1].replace('I','1')) if r else 0,'OBAMA':int(d[1]) if d else 0}
o['Cedar City 5.2']['OBAMA']=11  # printed "1 ] 22.92%"
for c,v in json.loads((Path(__file__).parent/'ut_2012_scans.json').read_text()).items():
    if c[0]!='_': out[c]={p:{'ROMNEY':z['R'],'OBAMA':z['D'],'OTHER':z.get('O',0)} for p,z in v.items()}
fips=county_fips('UT'); fk={re.sub('[^a-z]','',k.lower().replace(' county','')):v for k,v in fips.items()}
PT={'ROMNEY':'REPUBLICAN','OBAMA':'DEMOCRAT','STEIN':'GREEN','JOHNSON':'LIBERTARIAN','GOODE':'CONSTITUTION'}
rows=[]
for c,o in sorted(out.items()):
    f=fk[re.sub('[^a-z]','',c.lower())]; got=collections.Counter()
    for p,v in o.items():
        for k,n in v.items():
            if n: rows.append((f,'',str(p).upper(),'PRES','',k,PT.get(k,''),False,'TOTAL',n)); got[k if k in ('ROMNEY','OBAMA') else 'OTHER']+=n
    want={'ROMNEY':T[c]['ROMNEY'],'OBAMA':T[c]['OBAMA'],'OTHER':sum(T[c].values())-T[c]['ROMNEY']-T[c]['OBAMA']}
    for k,n in want.items():
        if n>got[k]: rows.append((f,'','COUNTY FLOATING','PRES','',k,PT.get(k,''),False,'TOTAL',n-got[k]))
        if n!=got[k]: print(c,k,'read',got[k],'canvass',n)
F=Path('data-entry/precincts/raw/medsl/2012/by_state/UT.official.parquet'); old=pd.read_parquet(F)
new=pd.concat([old[old.office!='PRES'],pd.DataFrame(rows,columns=COLS)[old.columns]],ignore_index=True); new.to_parquet(F)
print(len(out),'counties',len(rows),'rows',new[new.office=='PRES'].groupby('party').votes.sum().to_dict(),'was',old[old.office=='PRES'].groupby('party').votes.sum().to_dict())
