"""Rows of any county document (PDF text, workbook, HTML, CSV, plain text): list of (page or sheet, text, [(x, number, start)])."""
import re,subprocess,csv,os,html,pandas as pd,warnings,io
warnings.filterwarnings('ignore')
NUM=re.compile(r'(?<![\w.#/-])(\d{1,3}(?:,\d{3})+|\d+)(?![\w,%/:-]|\.\d)(?!\s*%)')
def fromlines(L,pg=0):
    out=[]
    for l in L:
        if not l.strip(): continue
        l2=re.sub(r'\d+\.\d+\s*%?|\.\d+\s*%|\d+\s*%',lambda m:' '*len(m[0]),l)
        n=[((m.start()+m.end())/2,int(m[1].replace(',','')),m.start(),m.end()) for m in NUM.finditer(l2)]
        if len(n)>1 and (n[0][1]<60 or l2[n[0][2]]=='0') and re.search('[A-Za-z]',l2[:n[0][2]]):  # a district number that belongs to the label
            g0=n[0][2]-len(l2[:n[0][2]].rstrip()); g1=n[1][2]-n[0][3]
            if g0<=6 and g1>g0 and (g1>2 or g0==1): n=n[1:]
        out.append((pg,l,[x[:3] for x in n]))
    return out
def fromgrid(d,pg=0):
    out=[]
    for r in d.values.tolist():
        n=[];lab=[]
        for j,v in enumerate(r):
            if v is None or v!=v: continue
            if isinstance(v,(int,float)) and not isinstance(v,bool):
                if float(v).is_integer(): n.append((j,int(v),j))
                continue
            s=str(v).strip(); q=s.replace(',','')
            if q.isdigit(): n.append((j,int(q),j))
            elif s: lab.append(s)
        if n or lab: out.append((pg,' | '.join(lab),n))
    return out
def rows(f):
    e=f.rsplit('.',1)[-1].lower(); b=open(f,'rb').read(8)
    if e=='pdf':
        t=subprocess.run(['pdftotext','-layout',f,'-'],capture_output=True).stdout.decode('utf8','replace'); out=[]
        for i,p in enumerate(t.split('\f')): out+=fromlines(p.split('\n'),i)
        return out
    if e in('xls','xlsx') :
        try:
            x=pd.read_excel(f,sheet_name=None,header=None); out=[]
            for s,d in x.items(): out+=[(s,)+('',)*0]and fromgrid(d,s)
            return out
        except Exception as ex:
            if b[:1]!=b'<': print('xl fail',f,ex); return []
            e='htm'
    t=open(f,encoding='latin-1').read()
    if e in('htm','html'):
        if '<t' in t.lower():
            try:
                out=[]
                for i,d in enumerate(pd.read_html(io.StringIO(t),header=None)):
                    out+=fromgrid(d,i)
                if out: return out
            except Exception as ex: pass
        t=html.unescape(re.sub(r'<[^>]+>','',t))
    if e=='csv':
        R=list(csv.reader(io.StringIO(t))); w=max(map(len,R)); return fromgrid(pd.DataFrame([r+['']*(w-len(r)) for r in R]))
    return fromlines(re.split(r'\n|\f',t))
