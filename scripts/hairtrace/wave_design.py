"""ゆるふわロング（手で設計、参考 F08）: まん中で分けて左右へ流す前髪、顔まわりのうねる横髪、胸〜腰までゆるく波打つ後ろ髪。
毛先は丸い房（くるんと巻く）。作り方は docs/hair-howto.md の「B. 手で設計する」。"""
import sys, os, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from design import shape, flow, M, bang_shadow, side_stroke, f

def wave(x, y0, y1, amp=0.6, per=6.4, ph=0.0, step=2.0, grow=0.0):
    """縦にうねる縁: x を中心に sin で左右へ（下へ行くほど grow だけ外へ）"""
    n=max(2,int(abs(y1-y0)/step)); out=[]
    for i in range(n+1):
        y=y0+(y1-y0)*i/n
        out.append((x+grow*(y-y0)/(y1-y0)+amp*math.sin((y-y0)/per*2*math.pi+ph), y, 's'))
    return out
def lobes(x0,x1,y,n,d=0.8):
    """すその丸い房（x0 → x1）: 房の切れ目 c と丸いふくらみ s"""
    out=[]
    for i in range(n):
        a=x0+(x1-x0)*i/n; b=x0+(x1-x0)*(i+1)/n
        out+= [((a*0.5+b*0.5), y+d, 's')]
        if i<n-1: out.append((b, y-d*0.5, 'c'))
    return out
def wflow(x, y0, y1, amp=0.5, per=6.4, ph=0.0, w=0.3, tap=(1,0)):
    from design import taper
    pts=[(x+amp*math.sin((y-y0)/per*2*math.pi+ph), y) for y in [y0+(y1-y0)*i/30 for i in range(31)]]
    return taper(pts,w,tap)

# ---------------- 正面 ----------------
# 前髪: まん中で分けて左右へ（右半分 → 外から分け目へ）。束の先と抜けを交互に
BR=[(28.9,21.4,'c'),(27.9,22.6,'c'),(27.1,20.4,'c'),(25.7,20.8,'c'),(25.0,18.8,'c'),(23.4,18.8,'c'),(22.6,17.0,'c'),(21.2,16.8,'c')]
BANG=BR+[(20.0,15.4,'c')]+M(BR)[::-1]
# 右半分の外側: 頭 → 顔まわりのうねる横髪（胸の上まで、先はくるんと）
RIGHT=([(20,5.0,'s'),(25.4,5.6,'s'),(29.2,7.8,'s'),(31.0,11.4,'s'),(31.6,15.4,'s'),(31.6,19.0,'s')]
       +wave(31.8,21.6,36.4,amp=0.55,per=12,ph=0.4,grow=0.9)
       +[(33.4,38.6,'s'),(32.6,40.2,'c'),                                   # 毛先: 外から内へ巻く
         (31.4,39.4,'s'),(30.8,38.0,'c'),(29.9,38.8,'c'),
         (29.6,36.4,'s')]+wave(29.4,33.4,23.0,amp=0.45,per=-12,ph=0.4,grow=-0.4)+[(28.9,21.6,'s')])
FRONT=shape([RIGHT[0]]+RIGHT[1:-1]+BANG+M(RIGHT[1:-1])[::-1])
SHADOW=bang_shadow(BANG)
fl=[]
for gx,gy in ((27.1,20.4),(25.0,18.8),(22.6,17.0)):
    for s_ in (1,-1):
        X=lambda x: 20+s_*(x-20)
        fl.append(flow((X(20.6),7.0),(X(20.6+(gx-20)*0.4),10.2),(X(gx-0.6),gy-4.4),(X(gx),gy),(0.45,1),tap=(1,0)))
for s_ in (1,-1):
    X=lambda x: 20+s_*(x-20)
    fl.append(flow((X(24.6),6.6),(X(29.4),9.0),(X(30.6),14),(X(30.6),19.6),(0.4,0.95)))
for x,ph in ((30.6,0.4),(31.6,0.9)):
    fl.append(wflow(x,24,37.2,amp=0.45,per=12,ph=ph))
    fl.append(wflow(40-x,24,37.2,amp=-0.45,per=12,ph=ph))
# 分け目
fl.append(flow((20,6.4),(20,9),(20,12),(20,15.0),(0,1),tap=(1,1),w=0.26))
FRONT_LINES=' '.join(fl)
# 正面で体の後ろに見える後ろ髪（横髪の外へ少し、うねって胸〜腰）
BH=([(20,8.0,'s'),(28.6,9.0,'s'),(32.2,13.6,'s')]+wave(33.0,18,40.0,amp=0.6,per=12,ph=1.2,grow=1.4)
    +[(34.6,42.4,'c')])
FRONT_BACK=shape(BH+lobes(34.6,20,42.4,4,1.0)+[(20,42.0,'c')]+M(lobes(34.6,20,42.4,4,1.0))[::-1]+M(BH[1:])[::-1])
FRONT_BACK_LINES=' '.join([wflow(33.4,30,41.6,amp=0.5,per=12,ph=1.6),wflow(6.6,30,41.6,amp=-0.5,per=12,ph=1.6)])

# ---------------- 横（右向き） ----------------
BANG_S=[(21.2,20.6,'c'),(22.6,21.6,'c'),(23.2,19.6,'c'),(24.8,20.2,'c'),(25.4,18.2,'c'),(27.0,18.6,'c'),(27.8,16.8,'c'),(29.3,17.2,'c')]
SP=([(29.2,15.0,'s'),(28.0,9.8,'s'),(24.6,6.4,'s'),(19.0,5.0,'s'),(13.2,6.0,'s'),(8.6,9.2,'c'),(6.0,13.8,'s'),
            (5.6,18.6,'s'),(6.2,22.6,'s'),(7.0,26.0,'s'),(7.8,29.0,'c'),
            (9.6,27.4,'s'),(12.4,25.6,'s'),(15.4,24.4,'s'),(17.4,23.4,'c')]
           +wave(17.6,25.4,33.0,amp=0.45,per=12,ph=0.2,grow=-0.4)
           +[(17.0,35.0,'s'),(17.9,36.2,'c'),(19.0,35.2,'s'),(19.6,34.0,'c'),(20.4,34.6,'c')]       # 耳の前の髪: くるんと
           +wave(20.2,32.0,22.6,amp=0.4,per=-12,ph=0.2,grow=0.6)+BANG_S+[(29.6,16.0,'s')])
SIDE=shape(SP)
# 線は生えぎわから前と上を回って後頭部まで。後ろ髪と重なる後ろ側は引かない（ロングと同じく一体に見せる）
SIDE_STROKE=side_stroke(SP,(17.4, 23.4),(8.6,9.2))
sl=[]
for gx,gy in ((23.2,19.6),(25.4,18.2),(27.8,16.8)):
    sl.append(flow((20.2,6.0),(23,8),(gx-0.8,gy-5),(gx,gy),(0.55,1),tap=(1,0)))
sl.append(flow((18.4,7.0),(12,8),(8.4,14),(8.0,24),(0.3,0.95)))
sl.append(wflow(18.9,24,34.6,amp=0.4,per=12,ph=0.2))
SIDE_LINES=' '.join(sl)
SB=[(15.0,7.0,'s'),(9.0,8.0,'s'),(5.4,12.4,'s')]+wave(4.4,17,39.6,amp=0.6,per=12,ph=1.0,grow=-1.2)+[(3.4,42.0,'c')]
SIDE_BACK=shape(SB+lobes(3.4,13.4,42.2,3,1.0)+[(13.6,41.6,'c')]+wave(13.6,38,22,amp=0.4,per=-12,ph=1.0,grow=1.6)+[(16.4,13,'s')])
SIDE_BACK_LINES=' '.join(wflow(x,26,41.2,amp=0.5,per=12,ph=1.0) for x in (6.4,9.0,11.6))

# ---------------- 後ろ ----------------
HALF=[(20,5.0,'s'),(26.0,5.8,'s'),(30.0,8.6,'s'),(32.0,12.4,'s'),(32.6,16.6,'s')]+wave(33.0,19,40.0,amp=0.6,per=12,ph=1.2,grow=1.4)+[(34.6,42.4,'c')]
BOT=lobes(34.6,20,42.4,4,1.0)
BACK=shape(HALF+BOT+[(20,42.0,'c')]+M(BOT)[::-1]+M(HALF[1:])[::-1])
bl=[]
for x,ph in ((23.0,0.3),(27.0,1.0),(31.0,1.8)):
    bl.append(wflow(x,20,41.4,amp=0.5,per=12,ph=ph))
    bl.append(wflow(40-x,20,41.4,amp=-0.5,per=12,ph=ph))
BACK_LINES=' '.join(bl)

open('/home/user/rimpocket/src/view/art/pawn2/hairWave.ts','w').write(f"""// ゆるふわロング（手で設計、参考 F08）。scripts/hairtrace/wave_design.py で作る
// まん中で分けて左右へ流す前髪、顔まわりのうねる横髪、ゆるく波打つ後ろ髪。毛先は丸い房
export const WAVE = {{
  front: '{FRONT}',
  frontLines: '{FRONT_LINES}',
  shadow: '{SHADOW}',
  frontBack: '{FRONT_BACK}',
  frontBackLines: '{FRONT_BACK_LINES}',
  side: '{SIDE}',
  sideLines: '{SIDE_LINES}',
  sideStroke: '{SIDE_STROKE}',
  sideBack: '{SIDE_BACK}',
  sideBackLines: '{SIDE_BACK_LINES}',
  back: '{BACK}',
  backLines: '{BACK_LINES}',
}};
""")
print('ok')
