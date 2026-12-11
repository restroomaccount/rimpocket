"""手で設計する髪型の共通の道具（docs/hair-howto.md の B）。
shape: 点の並び (x, y, 'c'|'s') → 閉じた形（c は角、s はなめらか）。flow: つむじなどから毛先へ流れる細い線"""
import sys; sys.path.insert(0,'tr')
from lib import cr, taper, f
import numpy as np
def shape(pts):
    n=len(pts); idx=[i for i,p in enumerate(pts) if p[2]=='c']
    if not idx: return cr([(x,y) for x,y,_ in pts],closed=True)
    s=''
    for a,b in zip(idx, idx[1:]+[idx[0]+n]):
        c=cr([pts[i%n][:2] for i in range(a,b+1)])
        s+= c if not s else ' L'+c[1:]
    return s+' Z'
def bez(p0,p1,p2,p3,n=40):
    t=np.linspace(0,1,n)[:,None]; P=[np.array(v,float) for v in (p0,p1,p2,p3)]
    return [tuple(v) for v in (1-t)**3*P[0]+3*(1-t)**2*t*P[1]+3*(1-t)*t**2*P[2]+t**3*P[3]]
def flow(p0,p1,p2,p3,frac=(0,1),w=0.32,tap=(1,1)):
    pts=bez(p0,p1,p2,p3); a=int(frac[0]*39); b=int(frac[1]*39)+1
    return taper(pts[a:b],w,tap)
def M(pts):
    """左右反転（x → 40 - x）"""
    return [(40-p[0],)+tuple(p[1:]) for p in pts]
def bang_shadow(bang):
    """前髪が顔に落とす影: 前髪の縁を 0.8 下へ"""
    sh=[(x,y+0.8) for x,y,_ in bang]
    return 'M'+f(sh[0][0])+' 13 '+' '.join(f'L{f(x)} {f(y)}' for x,y in sh)+' L'+f(sh[-1][0])+' 13 Z'
