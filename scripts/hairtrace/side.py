import sys; sys.path.insert(0,'tr')
from lib import *
V='side'
TOP,BANG,CHIN,BOT=46,297,476,546
def my(y):
    if y<=BANG: return 6.2+(y-TOP)*(20.3-6.2)/(BANG-TOP)
    if y<=CHIN: return 20.3+(y-BANG)*(28.4-20.3)/(CHIN-BANG)
    return 28.4+(y-CHIN)*(44-28.4)/(BOT-CHIN)
K=0.06
def mx(x): return 29.8-(x-92)*K
def M(pts): return curl_in([(mx(x),my(y)) for x,y in pts],cx=17.0,k=0.3)
def poly(pts): return 'M'+' L'.join(f'{f(x)} {f(y)}' for x,y in pts)
S=lambda p,e=1.6: simplify(p,e)
one=[tuple(p) for p in R[V][1]['pts']]  # 後ろの下(541,546) → 前(63,240)
iy=next(i for i,p in enumerate(one) if p[1]<=400)
outline=M(S(one[iy:]))           # (513,400) → 上 → 前髪の先
front=M(S(chain(V,[29])))        # (62,242) → (84,297)
bang=M(simplify(chain(V,[34,22,41,20,16,36]),3.5,sigma=1.5))
lockF=M(S(chain(V,[13,18,31]),1.4))  # 前の縁 上→毛先
lockB=M(S(chain(V,[28,21],first_rev=True),1.4))  # 毛先(230,525) → 上(315,316)
lockB=[p for p in lockB if p[1]>=my(415)-0.01] or lockB
lockB=M(S(seg(V,28)[::-1],1.4))   # (230,525)→(308,415)
cut=M([(331,407),(513,400)])
CROWN=cr(outline)+' L'+cr(front)[1:]+' L'+poly(bang)[1:]+' L'+cr(lockF)[1:]+' L'+cr(lockB)[1:]+' L'+poly(cut)[1:]+' Z'
CROWN_LINE=cr(outline)+' L'+cr(front)[1:]+' L'+poly(bang)[1:]+' L'+cr(lockF)[1:]+' L'+cr(lockB)[1:]
# 後ろの髪
lower=[p for p in one if p[1]>=330]  # (541,546)→(510,330)
lowM=M(S(lower[::-1]))  # 上→下
earB=M(S(chain(V,[10,35,32]),1.4))  # (331,408)→(376,543)
xs=[f(v) for v in []]
a=lowM[-1][0]; b=earB[-1][0]
n=6; hem=''
pts=[a+(b-a)*k/n for k in range(n+1)]
for p,q in zip(pts,pts[1:]):
    hem+=f' Q{f((p+q)/2)} 44.9 {f(q)} 44.0'
BACK=cr(lowM)+hem+' L'+cr(earB[::-1])[1:]+f' L{f(mx(331))} {f(my(330))} Z'
BACK_LINE=cr(lowM)+hem+' L'+cr(earB[::-1])[1:]
W=0.42
fl=[]
for i in [3,42,9,38,15,33]:
    p=sorted(seg(V,i),key=lambda q:-q[1]); fl.append(taper(M(S(p,1.0)),W,(0,1)))
p=chain(V,[21,8],first_rev=True)  # 下→上
fl.append(taper(M(S(p,1.0)),W*1.1,(0,1)))
bl=[]
for i in [6,37,23,11,0,40,5,12]:
    p=sorted(seg(V,i),key=lambda q:q[1])
    if len(p)<20: continue
    bl.append(taper(M(S(p,1.0)),W,(1,0 if p[-1][1]>=538 else 1)))
open('/home/user/rimpocket/src/view/art/pawn2/hairLong.ts','a').write(f"""// 横向き（参考は左向き。左右を反転して右向きに）
export const LS_CROWN = '{CROWN}';
export const LS_CROWN_LINE = '{CROWN_LINE}';
export const LS_CROWN_LINES = '{' '.join(fl)}';
export const LS_BACK = '{BACK}';
export const LS_BACK_LINE = '{BACK_LINE}';
export const LS_BACK_LINES = '{' '.join(bl)}';
""")
print(lockF[0],lockF[-1],lockB[0],lockB[-1],bang[0],bang[-1],outline[0],outline[-1])
