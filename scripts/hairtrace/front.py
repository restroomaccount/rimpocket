import sys; sys.path.insert(0,'tr')
from lib import *
V='front'
TOP,BANG,CHIN,BOT=40,299,485,549
def my(y):
    if y<=BANG: return 6.2+(y-TOP)*(20.3-6.2)/(BANG-TOP)
    if y<=CHIN: return 20.3+(y-BANG)*(28.6-20.3)/(CHIN-BANG)
    return 28.6+(y-CHIN)*(44-28.6)/(BOT-CHIN)
K=16.8/280
def mx(x):
    if x>430: return 28.4+(x-430)*K*0.68
    if x<150: return 11.6-(150-x)*K*0.68
    return 20+(x-290)*K
def mxd(x): return 20+(x-327)*K
def M(pts,f=mx,ym=None): return narrow_out([(f(x),(ym or my)(y)) for x,y in pts])
def myL(y):  # 横髪: 後ろの髪より短く（毛先 y40.5）
    return my(y) if y<=CHIN else 28.6+(y-CHIN)*(40.5-28.6)/(BOT-CHIN)
def mir(pts): return [(40-x,y) for x,y in pts][::-1]
S=lambda p,e=1.6: simplify(p,e)
dome=R[V][16]['pts']
domeR=[tuple(p) for p in dome if p[0]>=327]
domeR.sort(key=lambda p:p[1])  # 上→下
# 右の横髪: 外側（上→毛先）と内側（毛先→上: 顔のわき）
outR=M(S(chain(V,[52,41,14,22],first_rev=True)),ym=myL)
inR=M(S(chain(V,[48,35],first_rev=True)),ym=myL)
# 毛先はとがらせる: 外と内の終わりの間の少し下に先を置く
tipR=((outR[-1][0]+inR[0][0])/2-0.3,max(outR[-1][1],inR[0][1])+1.2)
outR=outR+[tipR]  # 下(415,532)→上(430,298)
# 前髪の縁（右→左）
bang=M(simplify(chain(V,[20,5,18,40,27,3,17,26],first_rev=True),3.5,sigma=1.5))
# 頭頂: ドームの右の (447,72) あたりから上を通って左へ
topR=[p for p in domeR if p[1]<=72]
topRm=M(S(sorted(topR,key=lambda p:-p[1])),mxd)  # 下→上（右側）
crownTop=topRm+mir(topRm)[1:]  # 右下→頂→左下
# 横髪の上の端（外側の線の始まり）とドームを結ぶ
start=crownTop[-1]
front=[crownTop, mir(outR)[::-1][::-1]]
def poly(pts): return 'M'+' L'.join(f'{f(x)} {f(y)}' for x,y in pts)
cl=crownTop[::-1]
FRONT=cr(cl)+' L'+cr(outR)[1:]+' L'+cr(inR)[1:]+' L'+poly(bang)[1:]+' L'+cr(mir(inR))[1:]+' L'+cr(mir(outR))[1:]+' Z'
# 後ろの髪: ドームの右半分を左右に。すそは毛先の小さな山
dR=M(S(domeR,1.6),mxd)   # 上→下
# 正面で見える後ろの髪の幅: 1 = 線画のまま、0 = 横髪の外側の線と同じ
import os
BW=float(os.environ.get('BW','0.33'))
if BW<1:
    lk=outR[:-1]  # とがった先を除いた横髪の外側
    ly=np.array([p[1] for p in lk]); lx=np.array([p[0] for p in lk])
    y0=lk[0][1]
    dense=smooth(dR,1.0,0.3)
    out=[]
    for x,y in dense:
        if y<y0-3: out.append((x,y)); continue
        xl=float(np.interp(y,ly,lx))
        r=min(max((y-(y0-3))/5,0),1)  # 上は少しずつ寄せる
        sb=1-(1-BW)*r
        out.append((xl+sb*(x-xl),y))
    dR=simplify(out,0.05,sigma=0)
left=mir(dR)
BACK=cr(dR)+hem_clumps(dR[-1][0],left[0][0],9)+' L'+cr(left)[1:]+' Z'
# 前髪のかげ（顔に落ちる）: 前髪の縁を 1.0 下げ、上を閉じる
sh=[(x,y+1.0) for x,y in bang]
SHADOW=f'M{f(sh[0][0]+0.6)} 13 L{f(sh[0][0]+0.6)} {f(sh[0][1])} L'+poly(sh)[1:]+f' L{f(sh[-1][0]-0.6)} {f(sh[-1][1])} L{f(sh[-1][0]-0.6)} 13 Z'
# 毛の流れの線（細く短く: 前髪の縁の側だけ残す）
W=0.34
def keep(p,frac):
    p=S(p,1.0); m=M(p)
    d=np.r_[0,np.cumsum(np.hypot(*np.diff(np.array(m),axis=0).T))]
    return [q for q,dd in zip(m,d) if dd<=d[-1]*frac] if len(m)>2 else m
fl=[]
for i in [21,36,53,9,15]:
    p=sorted(seg(V,i),key=lambda q:-q[1])  # 下→上
    k=keep(p,0.6)
    if len(k)>=2: fl.append(taper(k,W,(0,1)))
for i in [32,31]:
    p=sorted(seg(V,i),key=lambda q:-q[1]); k=keep(p,0.4)
    if len(k)>=2: fl.append(taper(k,W,(0,1)))
FRONT_LINES=' '.join(fl)
# 線の分け方: 黒い線 = 頭の上の輪郭・顔に接する縁・毛先、やわらかい線 = 横髪と後ろ髪の境
EDGE=cr(cl)+' M'+cr([outR[-1]]+inR)[1:]+' L'+poly(bang)[1:]+' L'+cr(mir(inR)+[mir(outR)[0]])[1:]
SEAM=cr(outR)+' '+cr(mir(outR))
# 横髪が後ろの髪に落とす影（外側へ 1.1 の帯）
def band(p,dx):
    return cr(p)+' L'+cr([(x+dx,y+0.35) for x,y in p][::-1])[1:]+' Z'
CAST=band(outR,0.6)+' '+band(mir(outR),-0.6)
bl=[]
for i in [29,51]:
    p=sorted(seg(V,i),key=lambda q:q[1]); m=M(S(p,1.0),mxd); e=0 if p[-1][1]>=538 else 1; bl.append(taper(m,W,(1,e))); bl.append(taper(mir(m),W,(1,e)))
BACK_LINES=' '.join(bl)
out=f"""// 自動生成: ミニキャラ髪型表（線画）F07 の正面を写したもの。scratchpad の tr/front.py で作る
export const L_FRONT = '{FRONT}';
export const L_BACK = '{BACK}';
export const L_BANG_SHADOW = '{SHADOW}';
export const L_FRONT_LINES = '{FRONT_LINES}';
export const L_FRONT_EDGE = '{EDGE}';
export const L_FRONT_SEAM = '{SEAM}';
export const L_FRONT_CAST = '{CAST}';
export const L_BACK_LINES = '{BACK_LINES}';
"""
open('/home/user/rimpocket/src/view/art/pawn2/hairLong.ts','w').write(out)
print(len(out))
