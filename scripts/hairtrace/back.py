import sys; sys.path.insert(0,'tr')
from lib import *
V='back'
TOP,BANG,CHIN,BOT=40,299,485,549
def my(y):
    if y<=BANG: return 6.2+(y-TOP)*(20.3-6.2)/(BANG-TOP)
    if y<=CHIN: return 20.3+(y-BANG)*(28.6-20.3)/(CHIN-BANG)
    return 28.6+(y-CHIN)*(44-28.6)/(BOT-CHIN)
K=0.06
def mx(x): return 20+(x-296)*K
def M(pts): return [(mx(x),my(y)) for x,y in pts]
S=lambda p,e=1.6: simplify(p,e)
o=M(S(seg(V,3)))  # 左下 → 上 → 右下
a=o[-1][0]; b=o[0][0]
n=9; hem=''
pts=[a+(b-a)*k/n for k in range(n+1)]
for p,q in zip(pts,pts[1:]): hem+=f' Q{f((p+q)/2)} 44.9 {f(q)} 44.0'
FULL=cr(o)+hem_u(o[-1][0],o[0][0],9,y=44.0,lift=0)+' Z'
W=0.42; bl=[]
for i in [0,15,16,9,4,12,2,14,7,8,5,17,11,1,10,6,13]:
    p=sorted(seg(V,i),key=lambda q:q[1]); m=M(S(p,1.0))
    if len(m)<2: continue
    if len(p)<20: continue
    bl.append(taper(m,W,(1,0 if p[-1][1]>=540 else 1)))
open('/home/user/rimpocket/src/view/art/pawn2/hairLong.ts','a').write(f"""// 後ろ姿
export const LB_FULL = '{FULL}';
export const LB_LINES = '{' '.join(bl)}';
""")
print(o[0],o[-1])
