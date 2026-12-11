import json, numpy as np, cv2
R=json.load(open('tr/skel.json'))
def seg(view,i,rev=False,a=None,b=None):
    p=[tuple(v) for v in R[view][i]['pts']]
    if a is not None or b is not None: p=p[a:b]
    return p[::-1] if rev else p
def simplify(pts,eps=1.6,closed=False):
    a=np.array(pts,np.float32).reshape(-1,1,2)
    s=cv2.approxPolyDP(a,eps,closed).reshape(-1,2)
    return [tuple(map(float,v)) for v in s]
def f(v): return ('%.2f'%v).rstrip('0').rstrip('.')
def cr(pts,closed=False,t=0.5):
    """Catmull-Rom -> cubic bezier path (points already mapped)"""
    n=len(pts); P=pts
    s=f'M{f(P[0][0])} {f(P[0][1])}'
    rng=range(n) if closed else range(n-1)
    for i in rng:
        p0=P[i-1] if (i>0 or closed) else P[i]
        p1=P[i]; p2=P[(i+1)%n]; p3=P[(i+2)%n] if (i+2<n or closed) else P[(i+1)%n]
        c1=(p1[0]+(p2[0]-p0[0])*t/3,p1[1]+(p2[1]-p0[1])*t/3)
        c2=(p2[0]-(p3[0]-p1[0])*t/3,p2[1]-(p3[1]-p1[1])*t/3)
        s+=f' C{f(c1[0])} {f(c1[1])} {f(c2[0])} {f(c2[1])} {f(p2[0])} {f(p2[1])}'
    return s+(' Z' if closed else '')
def corner_path(groups,closed=True):
    """groups: list of point lists; smooth inside each group, sharp corners between groups"""
    s=''
    for gi,g in enumerate(groups):
        c=cr(g)
        s+= (c if gi==0 else ' L'+c[1:])
    return s+(' Z' if closed else '')
def taper(pts,w0,tap=(1,1)):
    """polyline -> tapered filled polygon; tap: (start,end) 1=taper to point,0=blunt"""
    P=np.array(pts,float)
    # resample
    d=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]
    L=d[-1]; n=max(4,int(L/0.25))
    t=np.linspace(0,L,n); P=np.c_[np.interp(t,d,P[:,0]),np.interp(t,d,P[:,1])]
    T=np.gradient(P,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]+1e-9
    N=np.c_[-T[:,1],T[:,0]]
    u=t/L
    w=np.ones(n)
    if tap[0]: w*=np.clip(u/0.35,0.08,1)
    if tap[1]: w*=np.clip((1-u)/0.35,0.08,1)
    w*=w0/2
    A=P+N*w[:,None]; B=(P-N*w[:,None])[::-1]
    ring=np.r_[A,B]
    return 'M'+' L'.join(f'{f(x)} {f(y)}' for x,y in ring)+' Z'
def chain(view,ids,first_rev=False):
    out=[]
    for k,i in enumerate(ids):
        p=seg(view,i)
        if k==0:
            if first_rev: p=p[::-1]
        else:
            e=out[-1]
            if np.hypot(p[-1][0]-e[0],p[-1][1]-e[1])<np.hypot(p[0][0]-e[0],p[0][1]-e[1]): p=p[::-1]
        out+=p
    return out
