"""線画の髪型を「囲まれた領域」から写す（ボブなど）。
使い方: STYLE=f06 python3 -I tr/region.py <出力名> [すその縦の倍率]
正面・後ろは右半分を左右に写して左右対称に。顔の穴は自分の顔の形との重なりだけ抜く。"""
import sys, os, json, numpy as np, cv2
sys.path.insert(0,'tr')
from lib import *
st=STYLE; name=sys.argv[1]; KB=float(sys.argv[2]) if len(sys.argv)>2 else 0.05
CUT=int(os.environ.get('CUT','565'))
U=40  # 頭の座標 1 あたりのピクセル
K=16.8/280
def my_f(y):
    return np.where(y<=299, 6.2+(y-40)*(14.1/259), np.where(y<=485, 20.3+(y-299)*(8.3/186), 28.6+(y-485)*KB))
def inv_y(Y):
    ys=np.arange(0,640,0.25); return np.interp(Y,my_f(ys),ys)
def mx_front(x):
    return np.where(x>430,28.4+(x-430)*K*0.68,np.where(x<150,11.6-(150-x)*K*0.68,20+(x-290)*K))
def inv_x_front(X):
    xs=np.arange(0,640,0.25); return np.interp(X,mx_front(xs),xs)
def mx_side(x): return 29.8-(x-92)*K
def inv_x_side(X): return 92+(29.8-X)/K
def mx_back(x): return 20+(x-296)*K
def inv_x_back(X): return 296+(X-20)/K
# 自分の顔の形（頭の座標）
def bez(p0,p1,p2,p3,n=24):
    t=np.linspace(0,1,n)[:,None]; P=[np.array(v,float) for v in (p0,p1,p2,p3)]
    return list((1-t)**3*P[0]+3*(1-t)**2*t*P[1]+3*(1-t)*t**2*P[2]+t**3*P[3])
FACE=[(11.6,13),(28.4,13),(28.4,18.2)]+bez((28.4,18.2),(28.6,24),(26.8,28.6),(20,28.6))+bez((20,28.6),(13.2,28.6),(11.4,24),(11.6,18.2))
S_FACE=[(14,14),(25.6,14)]+bez((25.6,14),(26.8,15.8),(26.8,18),(26.8,19.6))+bez((26.8,19.6),(26.8,21),(28,22),(29.8,22.8))+[(26.8,28.2)]+bez((26.8,28.2),(24,29.2),(18.2,27.8),(14.4,25))
def poly_mask(pts,shape):
    m=np.zeros(shape,np.uint8); cv2.fillPoly(m,[np.round(np.array(pts)*U).astype(np.int32)],1); return m>0
def ref_masks(view,face_seed):
    g=cv2.imread(f'tr/{st}/{view}.png',0); g[CUT:]=255
    if view=='front': g[:60,:130]=255
    line=(g<175).astype(np.uint8)
    H,W=line.shape
    def flood_out(ln):
        f=(1-ln).astype(np.uint8); m=np.zeros((H+2,W+2),np.uint8)
        for sx,sy in [(0,0),(W-1,0),(0,H-1),(W-1,H-1),(W//2,H-1)]+NECK.get(view,[]):
            if f[sy,sx]==1: cv2.floodFill(f,m,(sx,sy),2)
        return f==2
    k=lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(n,n))
    # 外形: 線を太らせて すき間を閉じてから外を塗り、太らせた分を戻す（閉じる処理）。首などの細い線は開く処理で消す
    R0=int(os.environ.get('CLOSE','19'))
    exterior=flood_out(cv2.dilate(line,k(R0)))
    sil=cv2.erode((~exterior).astype(np.uint8),k(R0))
    sil=cv2.morphologyEx(sil,cv2.MORPH_OPEN,k(int(os.environ.get('OPEN','23'))))>0
    exterior=~sil
    # 顔: すき間を閉じた線で囲まれた所を塗り、線の中ほどまで広げる
    free7=(1-cv2.dilate(line,k(7))).astype(np.uint8)
    face=np.zeros_like(sil)
    for s in face_seed:
        ff=free7.copy(); m=np.zeros((H+2,W+2),np.uint8); cv2.floodFill(ff,m,s,3); face|=(ff==3)
    if face.any(): face=cv2.dilate(face.astype(np.uint8),k(int(os.environ.get('FACEDIL','21'))))>0
    hair=cv2.morphologyEx((sil&~face).astype(np.uint8),cv2.MORPH_OPEN,k(9))>0
    dbg=np.dstack([line*255,sil.astype(np.uint8)*120,face.astype(np.uint8)*255]); cv2.imwrite(f'tr/{st}/{view}_dbg.png',dbg)
    return exterior, face, hair
def warp(mask,ix,iy):
    Y,X=np.mgrid[0:50*U,0:40*U].astype(np.float32)/U
    mx=ix(X[0]).astype(np.float32); myy=iy(Y[:,0]).astype(np.float32)
    MX=np.tile(mx,(Y.shape[0],1)); MY=np.tile(myy[:,None],(1,X.shape[1]))
    return cv2.remap(mask.astype(np.uint8)*255,MX,MY,cv2.INTER_LINEAR,borderValue=0)>127
def contours(mask,sigma=float(os.environ.get('SIG','4.5')),eps=1.2):
    cs,hier=cv2.findContours(mask.astype(np.uint8),cv2.RETR_CCOMP,cv2.CHAIN_APPROX_NONE)
    out=[]
    for c in cs:
        if cv2.contourArea(c)<U*U*0.3: continue
        p=[tuple(v) for v in c.reshape(-1,2).astype(float)]
        p=p+[p[0]]
        p=smooth(p,sigma*U/8,1.0)
        a=np.array(p,np.float32).reshape(-1,1,2)
        s=cv2.approxPolyDP(a,eps*U/20,True).reshape(-1,2)
        out.append(cr([(x/U,y/U) for x,y in s],closed=True))
    return ' '.join(out)
def sym(mask,cx=20):
    c=int(cx*U); m=mask.copy(); r=m[:,c:]; w=min(r.shape[1],c); m[:,c-w:c]=r[:,:w][:,::-1]; return m
def lines_of(view,hair_ref,mapx,mirror):
    """髪の中にある線（輪郭から離れている骨格線）を細い線に"""
    dist=cv2.distanceTransform(hair_ref.astype(np.uint8),cv2.DIST_L2,3)
    out=[]
    for p in R[view]:
        pts=p['pts']
        if len(pts)<int(os.environ.get('MINLINE','30')): continue
        if np.mean([y for x,y in pts])>float(os.environ.get('LINEMAXY','460')): continue  # 毛先の細かい線は描かない
        inside=np.mean([dist[y,x]>7 for x,y in pts])
        if inside<0.6: continue
        if mirror and np.mean([x for x,y in pts])<(290 if view=='front' else 296): continue
        q=sorted(pts,key=lambda v:v[1])
        ends=[dist[q[0][1],q[0][0]]>7, dist[q[-1][1],q[-1][0]]>7]
        m=[(float(mapx(np.array(x))),float(my_f(np.array(y)))) for x,y in simplify(q,1.0)]
        if len(m)<2: continue
        tp=(1 if ends[0] else 0, 1 if ends[1] else 0)
        out.append(taper(m,0.34,tp))
        if mirror: out.append(taper([(40-x,y) for x,y in m],0.34,tp))
    return ' '.join(out)
# 首のあたり（あごの下の外）。ここからも外を塗る
NECK={'front':[(290,515),(290,540)],'side':[(200,515),(230,540)],'back':[(296,540)]}
res={}
for view,seed,ix,mapx,mirror,face in [('front',[(290,380)],inv_x_front,mx_front,True,FACE),('side',[(160,400)],inv_x_side,mx_side,False,S_FACE),('back',[],inv_x_back,mx_back,True,None)]:
    ext,fc,hair_ref=ref_masks(view,seed)
    hair_ref&=~fc
    hm=warp(hair_ref,ix,inv_y)
    if face is not None:
        ours=poly_mask(face,hm.shape)
        fm=warp(fc,ix,inv_y)
        Y,X=np.mgrid[0:hm.shape[0],0:hm.shape[1]]/U
        side_ok=(Y<27.4) if view=='front' else (X<21.0)
        hm=hm | (fm & ~ours & side_ok)   # 参考の顔が自分の顔より大きいところ（顔のわき）は髪で埋める
        hm=hm & ~(fm & ours)
    if mirror: hm=sym(hm)
    # 頭のてっぺんは丸く（左右に写したときのへこみを消す）: 上の部分を凸包で埋める
    top=hm.copy(); top[int(15*U):]=False
    pts=cv2.findNonZero(top.astype(np.uint8))
    if pts is not None:
        hull=cv2.convexHull(pts); tm=np.zeros(hm.shape,np.uint8); cv2.fillPoly(tm,[hull],1)
        tm[int(13*U):]=0
        hm=hm|(tm>0)
    if view=='front':
        # 正面の頭の上は だ円で丸く（横・後ろと同じ丸み）: y=CY より上を だ円に置きかえる
        CY=float(os.environ.get('CAPY','19'))*U; cy=int(CY)
        row=np.nonzero(hm[cy])[0]; xl,xr=row.min(),row.max()
        ys=np.nonzero(hm.any(axis=1))[0]; yt=ys.min()-float(os.environ.get('CAPUP','0.8'))*U
        a=(xr-xl)/2; b=CY-yt; cxp=(xl+xr)/2; ex=float(os.environ.get('CAPEX','2.0'))
        Y,X=np.mgrid[0:cy,0:hm.shape[1]]
        cs,_=cv2.findContours(hm.astype(np.uint8),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
        filled=np.zeros(hm.shape,np.uint8); cv2.drawContours(filled,cs,-1,1,-1)
        holes=(filled>0)&~hm
        hm[:cy]=((np.abs((X-cxp)/a)**ex+np.abs((Y-CY)/b)**ex)<=1)&~holes[:cy]
    # 毛先（下の方）はなめらかに: ぼかして しきい値で切る
    sig=float(os.environ.get('TIPSIG','0.45'))*U
    bl=cv2.GaussianBlur(hm.astype(np.float32),(0,0),sig)>0.5
    y0=int(float(os.environ.get('TIPY','26'))*U)
    hm=np.r_[hm[:y0],bl[y0:]]
    if view=='front':
        # 前髪が顔に落とす影: 髪を 1.0 下へずらし、顔の中で髪のない所
        sh=np.zeros_like(hm); d=int(1.0*U); sh[d:]=hm[:-d]
        shadow=sh & poly_mask(FACE,hm.shape) & ~hm
        res['shadow']=(contours(shadow,1.5,1.0),'')
    cv2.imwrite(f'tr/{st}/{view}_mask.png',hm.astype(np.uint8)*255)
    res[view]=(contours(hm),lines_of(view,hair_ref,mapx,mirror))
N=name.upper()
with open(f'/home/user/rimpocket/src/view/art/pawn2/hair{name.capitalize()}.ts','w') as fo:
    fo.write(f"// 自動生成: ミニキャラ髪型表（線画）{st.upper()} を写したもの。scripts/hairtrace/region.py で作る\n")
    fo.write(f"export const {N} = {{\n")
    for view,(d,l) in res.items():
        fo.write(f"  {view}: '{d}',\n")
        if view!='shadow': fo.write(f"  {view}Lines: '{l}',\n")
    fo.write("};\n")
print('ok')
