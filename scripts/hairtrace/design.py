"""手で設計する髪型の共通の道具（docs/hair-howto.md の B）。
shape: 点の並び (x, y, 'c'|'s') → 閉じた形（c は角、s はなめらか）。flow: つむじなどから毛先へ流れる細い線"""
import sys; sys.path.insert(0,'tr')
from lib import cr, taper, f
import numpy as np, math
def shape(pts):
    """pts: (x, y, 'c'|'s')。c は角（とがり）、s はなめらか。
    'BANG' をはさむと、前後の角（どちらも c）の間を前髪の目印 BANG にする（描くときに前髪4種のどれかをはめ込む）"""
    if 'BANG' in pts:
        k=pts.index('BANG'); pts=pts[:k]+pts[k+1:]
        assert pts[k-1][2]=='c' and pts[k%len(pts)][2]=='c'
        mark=(k-1)%len(pts)
    else: mark=None
    n=len(pts); idx=[i for i,p in enumerate(pts) if p[2]=='c']
    if not idx: return cr([(x,y) for x,y,_ in pts],closed=True)
    s=''
    for a,b in zip(idx, idx[1:]+[idx[0]+n]):
        if a==mark:
            q=pts[b%n]
            s+= (f'M{f(pts[a][0])} {f(pts[a][1])}' if not s else '')+f' BANG L{f(q[0])} {f(q[1])}'
            continue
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

def braid(p0,p1,p2,p3,w=3.2,n=4,tuft=2.4,taperk=0.75,notch=0.66,bulge=1.15):
    """三つ編み: 中心線（3次曲線）に沿って、左右の縁に互い違いのふくらみ（房のつなぎ目は c）。
    返り値: (外形, 中の線, 先の点)。先に房の先（毛先の小さな束）が付く"""
    import math
    C=bez(p0,p1,p2,p3,200)
    def at(t):
        i=min(199,int(t*199)); x,y=C[i]; x2,y2=C[min(199,i+1)] if i<199 else C[i]; x1,y1=C[max(0,i-1)]
        dx,dy=x2-x1,y2-y1; L=math.hypot(dx,dy) or 1; return x,y,-dy/L,dx/L
    half=lambda t: w/2*(1-(1-taperk)*t)
    L_=[];R_=[];lines=[]
    for k in range(n):
        for side,ph,acc in ((-1,0.0,L_),(1,0.5,R_)):
            t0=min(1,(k+ph)/n); tm=min(1,(k+ph+0.5)/n)
            x,y,nx,ny=at(t0); acc.append((x+side*nx*half(t0)*notch,y+side*ny*half(t0)*notch,'c'))
            x,y,nx,ny=at(tm); acc.append((x+side*nx*half(tm)*bulge,y+side*ny*half(tm)*bulge,'s'))
        # 中の線: 左の切れ目から中心の少し下へ / 右も
        for ph,side in ((0.0,-1),(0.5,1)):
            t0=(k+ph)/n; t1=min(1,(k+ph+0.55)/n)
            if t0<=0: continue
            x,y,nx,ny=at(t0); a=(x+side*nx*half(t0)*notch,y+side*ny*half(t0)*notch)
            xc,yc,_,_=at(t1); b=(xc,yc)
            lines.append(taper([a,((a[0]+b[0])/2,(a[1]+b[1])/2+0.2),b],0.3,(0,1)))
    xe,ye,nx,ny=at(1.0); he=half(1.0)*0.75
    # 結び目の下の毛先（3つの小さな束）
    tip=[(xe+nx*he,ye+ny*he,'c'),(xe+nx*he*1.6,ye+tuft*0.85,'c'),(xe+nx*he*0.5,ye+tuft*0.6,'c'),(xe,ye+tuft,'c'),
         (xe-nx*he*0.5,ye+tuft*0.6,'c'),(xe-nx*he*1.6,ye+tuft*0.85,'c'),(xe-nx*he,ye-ny*he,'c')]
    pts=L_[::-1]   # 上から: 左の縁を上へ戻る順にするため後で並べる
    outline=[(R_[0][0],R_[0][1],'c')]+R_[1:]+tip[:]+L_[::-1]
    return shape(outline),' '.join(lines),(xe,ye)

def open_shape(pts):
    """閉じない線（両端は c）。shape と同じ曲線になるよう、角 c で区切って曲線にする（'BANG' も使える）"""
    if 'BANG' in pts:
        k=pts.index('BANG'); pts=pts[:k]+pts[k+1:]; mark=k-1
    else: mark=None
    idx=[i for i,p in enumerate(pts) if p[2]=='c']
    assert idx[0]==0 and idx[-1]==len(pts)-1
    s=''
    for a,b in zip(idx, idx[1:]):
        if a==mark:
            s+=f' BANG L{f(pts[b][0])} {f(pts[b][1])}'; continue
        c=cr([p[:2] for p in pts[a:b+1]])
        s+= c if not s else ' L'+c[1:]
    return s
def side_stroke(pts, a, b):
    """横向きの頭の髪の線: 生えぎわの点 a から前・上を回って後頭部の点 b まで（後ろ髪と重なる所は線を引かない）"""
    xy=[p[:2] if p!='BANG' else None for p in pts]
    ia=xy.index(a); ib=xy.index(b)
    return open_shape(pts[ia:]+pts[:ib+1])

def bang_ends(pts):
    """'BANG' の前後の角（道の順）: [前の x, y, 後の x, y]"""
    k=pts.index('BANG'); a=pts[k-1]; b=pts[(k+1)%len(pts)]
    return [a[0],a[1],b[0],b[1]]

def tufts(pts, c=(20, 15), k=0.45):
    """とがった束の列: 角（c）の間に、外へ少しふくらんだ中間点（s）を足す。'BANG' や s の点はそのまま"""
    out = []
    for a, b in zip(pts, pts[1:]):
        out.append(a)
        if a == 'BANG' or b == 'BANG' or a[2] != 'c' or b[2] != 'c': continue
        mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        dx, dy = mx - c[0], my - c[1]; L = math.hypot(dx, dy) or 1
        out.append((mx + dx / L * k, my + dy / L * k, 's'))
    out.append(pts[-1])
    return out

