import json, numpy as np, cv2
import os
STYLE=os.environ.get('STYLE','f07')
# 線画から写すとき（A）だけ使う。手で設計する髪型（B）ではなくてよい
R=json.load(open(f'tr/{STYLE}/skel.json')) if os.path.exists(f'tr/{STYLE}/skel.json') else {}
def seg(view,i,rev=False,a=None,b=None):
    p=[tuple(v) for v in R[view][i]['pts']]
    if a is not None or b is not None: p=p[a:b]
    return p[::-1] if rev else p
def smooth(pts,sigma=5.0,step=1.5):
    """弧長で並べ直してガウスでならす（端は動かさない）"""
    P=np.array(pts,float)
    if len(P)<3: return [tuple(p) for p in P]
    d=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]
    L=d[-1]
    if L<step*3: return [tuple(p) for p in P]
    t=np.linspace(0,L,max(3,int(L/step)))
    Q=np.c_[np.interp(t,d,P[:,0]),np.interp(t,d,P[:,1])]
    r=min(int(sigma*3),len(Q)-1); k=np.exp(-0.5*(np.arange(-r,r+1)/sigma)**2); k/=k.sum()
    pad=np.r_[[2*Q[0]-Q[i] for i in range(r,0,-1)],Q,[2*Q[-1]-Q[-1-i] for i in range(1,r+1)]]
    S=np.c_[np.convolve(pad[:,0],k,'valid'),np.convolve(pad[:,1],k,'valid')]
    S[0]=Q[0]; S[-1]=Q[-1]
    return [tuple(p) for p in S]
def simplify(pts,eps=1.6,closed=False,sigma=5.0):
    if sigma: pts=smooth(pts,sigma)
    eps=max(eps,2.2)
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
def curl_in(pts,cx=20.0,y0=33.0,y1=44.0,k=0.3):
    """毛先を内へ寄せる（y0 から下で、中心 cx へ k の割合まで二乗で寄る）"""
    out=[]
    for x,y in pts:
        t=min(max((y-y0)/(y1-y0),0),1.05)
        out.append((cx+(x-cx)*(1-k*t**2.6),y))
    return out
def hem_u(a,b,n,cx=20.0,y=44.4,lift=1.1):
    """丸く内に巻いたすそ（外ほど上がる）。a→b を n 個の小さな山で"""
    s=''; xs=[a+(b-a)*i/n for i in range(n+1)]
    hw=max(abs(a-cx),abs(b-cx))
    yy=lambda x: y-lift*(abs(x-cx)/hw)**3
    for p,q in zip(xs,xs[1:]):
        m=(p+q)/2; s+=f' Q{f(m)} {f(yy(m)+0.7)} {f(q)} {f(yy(q))}'
    return s

def narrow_out(pts,cx=20.0,w=8.4,y0=20.0,y1=44.0,k=0.3):
    """顔の外の部分だけ、下ほど内へ詰める（頭と肩に沿わせる）"""
    out=[]
    for x,y in pts:
        t=min(max((y-y0)/(y1-y0),0),1)
        d=x-cx; a=abs(d)
        if a>w: a=w+(a-w)*(1-k*t)
        out.append((cx+(a if d>=0 else -a),y))
    return out
def hem_clumps(a,b,n,y=44.2,valley=1.5,var=(0.0,0.5,0.15,0.6,0.25,0.55,0.1,0.45,0.3)):
    """とがった房の並ぶすそ。a→b を n 房で。var は房ごとの長さの差"""
    s=''; xs=[a+(b-a)*i/n for i in range(n+1)]
    for i,(p,q) in enumerate(zip(xs,xs[1:])):
        m=(p+q)/2; yt=y+0.6-var[i%len(var)]; yv=y-valley
        s+=f' Q{f(p+(m-p)*0.55)} {f(yt-0.5)} {f(m)} {f(yt)} Q{f(m+(q-m)*0.45)} {f(yt-0.5)} {f(q)} {f(yv if i<n-1 else y)}'
    return s
