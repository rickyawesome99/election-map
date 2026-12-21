"""Find a contest's table inside a canvass document by its certified total row, and read the rows above it that add up to every line."""
import re
def edge(x): return x[2]+len(f"{x[1]:,}")
def clusters(R,ks,w):
    """right-edge columns of one page block; None unless there are at least w clear ones"""
    E=sorted(edge(x) for k in ks for x in R[k][2]); g=[]
    for e in E:
        if g and e-g[-1][-1]<=1: g[-1].append(e)
        else: g.append([e])
    g=[(a[0],a[-1]) for a in g if len(a)>=max(2,.25*len(ks))]
    return g[-w:] if len(g)>=w else None
def aligned(R,i,mode,lo,hi=None):
    A=R[i][2]; w=len(A); out=[]; hi=hi or i
    CL={}
    BL={}
    if mode=='cluster':
        b=0; empty=0
        for k in range(lo,hi):
            if len(R[k][2])<3: empty+=1; continue
            if empty>=2 or (k and R[k][0]!=R[k-1][0]): b+=1
            empty=0; BL[k]=b; CL.setdefault(b,[]).append(k)
        CL={p:clusters(R,ks,w) for p,ks in CL.items()}
    for k in range(lo,hi):
        r=R[k][2]; n=[x[1] for x in r]; v=None
        if mode=='col':
            d={x[0]:x[1] for x in r}; q=[d.get(a[0],0) for a in A]
            v=q if len(d)>=2 and any(a[0] in d for a in A) else None
        elif mode=='count':
            if len(n)>=w: v=n[-w:]
        elif mode=='left':  # trailing notes after the numbers
            if len(n)>=w: v=n[:w]
        elif mode=='pos':
            if len(n)>=w: v=n[-w:]
            elif len(n)>=3:
                v=[0]*w
                for x in r:
                    j=min(range(w),key=lambda j:abs(edge(A[j])-edge(x)))
                    if abs(edge(A[j])-edge(x))<=6: v[j]=x[1]
        elif mode=='cluster':
            g=CL.get(BL.get(k))
            if g and len(n)>=3:
                v=[0]*w
                for x in r:
                    for j,(a,b) in enumerate(g):
                        if a-1<=edge(x)<=b+1: v[j]=x[1]
        if v: out.append((k,v))
    return out
TOT=re.compile(r'\b(sub-?)?totals?\b|\bTOT\b',re.I)
def solve(R,i,targets,maxback=9000,need=2,grid=False,why=None,minrows=4):
    """R rows, i = the total row, targets = certified line values → (rows [(k,[vals aligned to targets])], mode) or None"""
    A=[x[1] for x in R[i][2]]; order=sorted(range(len(targets)),key=lambda q:-targets[q]); col=[None]*len(targets)
    big=[q for q in order if targets[q]>=max(20,.002*max(targets)) and A.count(targets[q])==1]
    if len(big)<need: big=[q for q in order[:2] if targets[q] in A]
    if len(big)<need: return None
    key=[A.index(targets[q]) for q in big]; T=[A[j] for j in key]; best=None
    for mode in (('count','col') if grid else ('count','cluster','pos','left')):
        plain=[]; run=[]; subs=[]
        for k,v in aligned(R,i,mode,max(0,i-maxback)):
            kv=[v[j] for j in key]; hit=False
            if sum(kv)>0 and not TOT.search(R[k][1]):
                s=[0]*len(key)
                for n,(kk,vv) in enumerate(reversed(run),1):
                    s=[a+vv[j] for a,j in zip(s,key)]
                    if s==kv and n>1 : hit=True; break
                    if n>400 or any(a>b for a,b in zip(s,kv)): break
            if not hit and sum(kv)>0 and subs:  # a total printed twice, or a total of the last few totals
                s=[0]*len(key)
                for sv in reversed(subs):
                    s=[a+b for a,b in zip(s,sv)]
                    if s==kv: hit=True; break
                    if any(a>b for a,b in zip(s,kv)): break
            if hit or TOT.search(R[k][1]): run=[]; subs.append(kv) if sum(kv) and kv not in subs[-1:] else None
            else: run.append((k,v)); plain.append((k,v))
        s=[0]*len(key); got=[]
        for k,v in reversed(plain):
            s2=[a+v[j] for a,j in zip(s,key)]
            if any(a>b for a,b in zip(s2,T)): 
                if why is not None: why.append((mode,len(got),s[:3],T[:3],k,R[k][1][:80]))
                break
            s=s2; got.append((k,v))
            if s==T and len(got)>=minrows: best=got[::-1]; break
            if s==T: break
        else:
            if why is not None: why.append((mode,'exhausted',len(got),s[:4],T[:4]))
        if best: break
    if not best: return None
    for q,j in zip(big,key): col[q]=j
    for q in order:
        if col[q] is None and targets[q]:
            col[q]=next((j for j in range(len(A)) if j not in col and sum(v[j] for _,v in best)==targets[q]),None)
    return [(k,[v[j] if j is not None else 0 for j in col]) for k,v in best if sum(v[j] for j in key)],mode

def free(R,targets,grid=False):
    """no total row: a run of equally wide rows whose sums are the certified lines"""
    import collections
    t1,t2=sorted(targets,reverse=True)[:2]; q1,q2=targets.index(t1),targets.index(t2)
    if t2<30: return None
    W=collections.defaultdict(list)
    for k,r in enumerate(R):
        if len(r[2])>=3 and not TOT.search(r[1]): W[len(r[2])].append((k,[x[1] for x in r[2]]))
    for w,L in sorted(W.items(),key=lambda z:-len(z[1])):
        if len(L)<5: continue
        for a in range(w):
            P=[0]
            for _,v in L: P.append(P[-1]+v[a])
            if P[-1]<t1: continue
            at={}
            for j,p in enumerate(P):
                if p-t1 in at:
                    i=at[p-t1]
                    for b in range(w):
                        if b!=a and sum(v[b] for _,v in L[i:j])==t2:
                            rows=L[i:j]; col=[None]*len(targets); col[q1]=a; col[q2]=b
                            for q in sorted(range(len(targets)),key=lambda q:-targets[q]):
                                if col[q] is None and targets[q]: col[q]=next((c for c in range(w) if c not in col and sum(v[c] for _,v in rows)==targets[q]),None)
                            return [(k,[v[c] if c is not None else 0 for c in col]) for k,v in rows if v[a]+v[b]],'free'
                at[p]=j
    return None
def refine(R,rows,key,grid=False,depth=0):
    """a list of towns → the districts of each, where the document has the town's own table with the same totals"""
    out=[]; used={k for k,_ in rows}; at={}
    for i,r in enumerate(R):
        if len(r[2])>=3:
            for x in r[2]: at.setdefault(x[1],set()).add(i)
    for k,v in rows:
        big=[q for q in key if v[q]]; hit=None
        if sum(v)>=60 and len(big)>=2:
            for i in sorted(set.intersection(*[at.get(v[q],set()) for q in big])):
                if i not in used:
                    z=solve(R,i,v,maxback=400,grid=grid,minrows=1)
                    if z and len(z[0])>=1 and all(kk not in used for kk,_ in z[0]) and (hit is None or len(z[0])>len(hit[1])): hit=(i,z[0])
        if hit: out+=[(kk,vv,k) for kk,vv in hit[1]]
        else: out.append((k,v,None))
    return out
