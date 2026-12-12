"""前髪4種（手で設計）: どの髪型にもはめ込める前髪の縁と、つむじから毛束へ流れる線。
髪型の頭の形には前髪の目印 BANG があり（design.shape）、その両端（顔のわきの角）を結んだ線を基準に、
前髪の点を [t（端から端への割合）, dy（基準の線からの上下）] で持つ。描くときに髪型の両端に合わせて置く。
  ぱっつん straight: 眉の高さで切りそろえ（一直線にはしない: 細い束と小さな抜け）
  流し swept: 左の分け目から右へ流す。右目の上に長い束
  センター分け split: まん中で分けて左右へ。額が見える
  すかし airy: 大小の毛束と三角の抜け（ボブなどの前髪）
作り方は docs/hair-howto.md。"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from design import flow, M, f

FA,FB=(28.9,20.8),(11.1,20.6)      # 正面の基準の両端（右 → 左）
SA,SB=(21.2,20.5),(29.5,20.4)      # 横向きの基準の両端（耳の側 → 顔の前）

def rel(pts,A,B):
    """前髪の点（両端を除く、A → B の順）を [t, dy] に"""
    out=[]
    for x,y in pts:
        t=(x-A[0])/(B[0]-A[0]); out.append([round(t,4), round(y-(A[1]+t*(B[1]-A[1])),3)])
    return out
def cut(x0,x1,y,dy=0.5,n=14):
    return [(x0+(x1-x0)*i/n, y+(dy if i%2 else -dy*0.3)) for i in range(1,n)]
def gaps(pts):
    """抜け（両どなりより上の点）"""
    return [p for i,p in enumerate(pts) if 0<i<len(pts)-1 and p[1]<pts[i-1][1] and p[1]<pts[i+1][1]]
def fan(C,gs,k=0.35,frac=(0.5,1)):
    return [flow(C,(C[0]+(gx-C[0])*k,9.5),(gx-0.4*(gx-20)/6,gy-5),(gx,gy),frac,tap=(1,0)) for gx,gy in gs]
def fan_s(C,gs):
    return [flow(C,(23,8),(gx-0.6,gy-6),(gx,gy),(0.55,1),tap=(1,0)) for gx,gy in gs]

B={}
# --- すかし（ボブの前髪） ---
F=[(27.7,22.2),(26.9,19.7),(25.5,21.4),(24.7,20.3),(23.0,21.0),(21.9,18.6),(20.5,20.6),(19.5,19.8),(17.9,21.0),(16.7,18.8),(15.1,21.3),(14.0,19.9),(12.4,22.1)]
S=[(22.6,21.3),(23.6,19.3),(25.0,20.9),(26.0,19.0),(27.4,20.7),(28.2,19.4)]
B['airy']=(F,S,fan((20,6.0),[(26.9,19.7),(21.9,18.6),(16.7,18.8),(14.0,19.9),(24.7,20.3)],k=0.3,frac=(0.55,1)),fan_s((18.4,6.2),gaps([SA]+S+[SB])))
# --- ぱっつん（姫カットの前髪） ---
F=cut(28.9,11.1,20.8)
S=[(22.6,21.1),(23.4,20.4),(25.0,21.2),(26.0,20.4),(27.4,21.2),(28.2,20.5)]
fl=[flow((20,6.0),(20+(gx-20)*0.35,9.5),(gx,15.6),(gx,20.4),(0.6,1),tap=(1,0)) for gx in (26.4,23.6,20.8,18.0,15.2)]
sl=[flow((20.2,6.0),(23,8),(gx-0.4,14.6),(gx,20.0),(0.6,1),tap=(1,0)) for gx in (23.4,26.0,28.2)]
B['straight']=(F,S,fl,sl)
# --- 流し（ポニーテールの前髪） ---
F=[(27.5,22.9),(26.4,19.5),(24.9,21.7),(23.7,19.9),(21.7,21.3),(20.5,18.9),(18.6,20.6),(17.4,18.6),(15.8,20.8),(14.6,19.7),(12.7,21.9)]
S=[(22.4,22.0),(23.2,19.4),(24.8,21.6),(25.8,19.2),(27.4,21.0),(28.2,19.6)]
C=(17.0,6.2)
fl=[flow(C,(C[0]+(gx-C[0])*0.4,9.5),(gx-0.8,gy-5),(gx,gy),(0.5,1),tap=(1,0)) for gx,gy in gaps([FA]+F+[FB])]
B['swept']=(F,S,fl,fan_s((20.2,6.0),gaps([SA]+S+[SB])))
# --- センター分け（ゆるふわロングの前髪） ---
BR=[(27.9,22.6),(27.1,20.4),(25.7,20.8),(25.0,18.8),(23.4,18.8),(22.6,17.0),(21.2,16.8)]
F=BR+[(20.0,15.4)]+[(40-x,y) for x,y in BR[::-1]]
S=[(22.6,21.6),(23.2,19.6),(24.8,20.2),(25.4,18.6),(27.0,19.2),(27.8,17.8),(28.8,19.6)]
fl=[]
for gx,gy in ((27.1,20.4),(25.0,18.8),(22.6,17.0)):
    for s_ in (1,-1):
        X=lambda x: 20+s_*(x-20)
        fl.append(flow((X(20.6),7.0),(X(20.6+(gx-20)*0.4),10.2),(X(gx-0.6),gy-4.4),(X(gx),gy),(0.45,1),tap=(1,0)))
fl.append(flow((20,6.4),(20,9),(20,12),(20,15.0),(0,1),tap=(1,1),w=0.26))   # 分け目
B['split']=(F,S,fl,fan_s((20.2,6.0),[(23.2,19.6),(25.4,18.6),(27.8,17.8)]))

js=lambda a: '['+', '.join(f'[{f(t)}, {f(d)}]' for t,d in a)+']'
body=''
for k,(F,S,fl,sl) in B.items():
    body+=f"""  {k}: {{
    front: {js(rel(F,FA,FB))},
    side: {js(rel(S,SA,SB))},
    frontLines: '{' '.join(fl)}',
    sideLines: '{' '.join(sl)}',
  }},
"""
open('/home/user/rimpocket/src/view/art/pawn2/hairBangs.ts','w').write(f"""// 前髪4種（手で設計）。scripts/hairtrace/bangs_design.py で作る
// 点は [t, dy]: 髪型の前髪の両端を結んだ線の上の割合 t と、そこからの上下 dy。流れの線は基準の両端（BANG_FRONT・BANG_SIDE）で描いたもの
export interface BangDef {{ front: [number, number][]; side: [number, number][]; frontLines: string; sideLines: string }}
/** 正面の基準の両端 [右 x, y, 左 x, y]・横向きの基準の両端 [耳の側 x, y, 顔の前 x, y] */
export const BANG_FRONT = [{FA[0]}, {FA[1]}, {FB[0]}, {FB[1]}] as const;
export const BANG_SIDE = [{SA[0]}, {SA[1]}, {SB[0]}, {SB[1]}] as const;
export const BANGS: Record<string, BangDef> = {{
{body}}};
""")
print('ok')
