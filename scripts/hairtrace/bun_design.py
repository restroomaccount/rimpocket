"""お団子（手で設計、参考 F18）: 耳の下の低いところで左右にお団子（頭の上は狐などの耳があるので低い位置にする）。
前髪は大小の毛束と三角の抜け、顔のわきに触角。髪はまん中の分け目から左右のお団子へ集まる。お団子は丸く、巻いた筋がうずを巻く。
作り方は docs/hair-howto.md の「B. 手で設計する」。"""
import sys, os, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from design import shape, flow, M, bang_shadow, taper, f

def bun(cx, cy, r, rot=0.0):
    """お団子: 少しでこぼこの丸（巻いた束が3つ）と、うずを巻く筋"""
    pts=[]
    for i in range(18):
        a=2*math.pi*i/18
        rr=r*(1+0.07*math.sin(3*a+rot))
        pts.append((cx+rr*math.cos(a), cy+rr*math.sin(a), 's'))
    out=shape(pts)
    ln=[]
    for k in range(2):
        sp=[(cx+r*(0.78-0.5*t)*math.cos(rot+k*math.pi+t*4.2), cy+r*(0.78-0.5*t)*math.sin(rot+k*math.pi+t*4.2)) for t in [i/30 for i in range(31)]]
        ln.append(taper(sp,0.34,(1,1)))
    # 影: 右下の三日月（外の丸に沿って、内側はゆるい弧）
    P=lambda d: (cx+r*1.2*math.cos(math.radians(d)), cy+r*1.2*math.sin(math.radians(d)))
    a0,a1=P(-30),P(150)
    shade=f'M{f(a0[0])} {f(a0[1])} A{f(r*1.2)} {f(r*1.2)} 0 0 1 {f(a1[0])} {f(a1[1])} A{f(r*1.55)} {f(r*1.55)} 0 0 0 {f(a0[0])} {f(a0[1])} Z'
    return out,' '.join(ln),shade

# ---------------- 正面 ----------------
BF=(31.9,23.2); R0=3.3   # 1/3 ほどを頭の後ろに隠す
BANG=[(28.9,20.8,'c'),
      (27.6,22.4,'c'),(26.7,19.8,'c'),(25.2,21.6,'c'),(24.0,19.4,'c'),(22.4,21.4,'c'),(21.3,19.0,'c'),
      (19.8,21.8,'c'),(18.5,19.4,'c'),(17.0,21.4,'c'),(15.8,19.6,'c'),(14.2,21.8,'c'),(13.1,20.0,'c'),
      (11.1,20.8,'c')]
RIGHT=[(20,5.0,'s'),(25.4,5.6,'s'),(29.2,7.8,'s'),(31.0,11.4,'s'),(31.4,15.4,'s'),(31.1,19.6,'s'),
       (30.6,22.4,'s'),(30.6,23.8,'s'),(31.0,25.0,'c'),                            # 横髪の先（鼻の高さ）
       (30.0,24.6,'s'),(29.3,25.6,'c'),
       (28.6,24.4,'s'),(28.5,23.0,'s'),(28.9,21.6,'s')]
FRONT=shape([RIGHT[0]]+RIGHT[1:-1]+BANG+M(RIGHT[1:-1])[::-1])
SHADOW=bang_shadow(BANG)
fl=[]
for gx,gy in [(26.7,19.8),(24.0,19.4),(21.3,19.0),(18.5,19.4),(15.8,19.6),(13.1,20.0)]:
    fl.append(flow((20,6.0),(20+(gx-20)*0.35,9.5),(gx-0.4*(gx-20)/6,gy-5),(gx,gy),(0.5,1),tap=(1,0)))
for s_ in (1,-1):
    X=lambda x: 20+s_*(x-20)
    fl.append(flow((X(24.6),6.6),(X(29.4),9.0),(X(30.8),15),(X(30.2),23.4),(0.4,0.95)))
    fl.append(flow((X(29.8),21),(X(29.6),22.8),(X(29.8),24.0),(X(30.2),24.8),(0,1),tap=(1,0)))
FRONT_LINES=' '.join(fl)
TAIL,TAIL_LINES,SH_F=bun(*BF,R0)

# ---------------- 横（右向き。手前のお団子は頭の上） ----------------
BS=(8.2,20.6)
BANG_S=[(21.2,20.5,'c'),(22.4,21.8,'c'),(23.4,19.2,'c'),(24.8,21.4,'c'),(26.0,19.0,'c'),(27.4,20.8,'c'),(28.2,19.4,'c'),(29.5,20.4,'c')]
SIDE=shape([(29.2,15.2,'s'),(28.0,9.8,'s'),(24.6,6.4,'s'),(19.0,5.0,'s'),(13.6,5.6,'s'),(10.0,7.4,'s'),
            (7.4,10.4,'s'),(5.8,14.4,'s'),(5.6,18.6,'s'),(6.6,22.0,'s'),(8.4,24.2,'s'),(10.0,25.4,'c'),
            (11.2,24.0,'s'),(13.6,22.8,'s'),(16.2,22.0,'s'),(18.0,22.0,'s'),
            (18.6,24.6,'s'),(18.7,27.8,'s'),(18.6,30.8,'c'),
            (19.6,28.8,'s'),(20.4,25.6,'s'),(20.8,22.8,'s')]+BANG_S+[(29.8,18.0,'s')])
sl=[]
for gx,gy in [(23.4,19.2),(26.0,19.0),(28.2,19.4)]:
    sl.append(flow((20.2,6.0),(23,8),(gx-0.6,gy-6),(gx,gy),(0.55,1),tap=(1,0)))
for sx,sy in [(21.0,6.2),(16.4,6.2),(11.6,8.0),(17.2,20.8)]:
    sl.append(flow((sx,sy),(sx-3,sy+4),(BS[0]+4.6,BS[1]-5),(BS[0]+2.6,BS[1]-2.4),(0.2,0.9)))
SIDE_LINES=' '.join(sl)
S_TAIL,S_TAIL_LINES,SH_S=bun(*BS,R0*1.04,rot=1.0)

# ---------------- 後ろ ----------------
BB=(30.6,21.4)
HALF=[(20,5.0,'s'),(26.0,5.8,'s'),(29.8,8.6,'s'),(31.6,12.4,'s'),(31.7,16.6,'s'),(30.9,21.0,'s'),(29.4,23.8,'s'),
      (27.8,25.4,'c'),(26.4,24.6,'s'),(24.4,25.4,'c'),(22.4,24.8,'s'),(20,25.6,'c')]
BACK=shape(HALF[:-1]+[HALF[-1]]+M(HALF[1:-1])[::-1])
bl=[]
for y in (6.4,9.6,12.8,16.0,19.2,22.4):
    bl.append(flow((20,y),(20,y+0.8),(20,y+1.6),(20,y+2.2),tap=(1,1),w=0.28))
for s_ in (1,-1):
    X=lambda x: 20+s_*(x-20)
    for y0 in (7.6,13.0,18.4):
        bl.append(flow((X(20.7),y0),(X(24),y0+1.4),(X(27.6),BB[1]-6+(y0-13)*0.3),(X(BB[0]-1.6),BB[1]-2.6),(0.05,0.9),tap=(1,1)))
    bl.append(flow((X(23.6),24.6),(X(25),22.8),(X(26.6),23.4),(X(BB[0]-2.4),BB[1]),(0,0.8),tap=(0,1)))
BACK_LINES=' '.join(bl)
B_TAIL,B_TAIL_LINES,SH_B=bun(*BB,R0*1.04,rot=0.5)

open('/home/user/rimpocket/src/view/art/pawn2/hairBun.ts','w').write(f"""// お団子（手で設計、参考 F18）。scripts/hairtrace/bun_design.py で作る
// 耳の下の低いところで左右にお団子（頭の上は耳があるので）。髪はまん中の分け目から左右のお団子へ集まる
export const BUN = {{
  front: '{FRONT}',
  frontLines: '{FRONT_LINES}',
  shadow: '{SHADOW}',
  side: '{SIDE}',
  sideLines: '{SIDE_LINES}',
  back: '{BACK}',
  backLines: '{BACK_LINES}',
  tail: {{
    twin: true,
    sideOver: true,
    front: '{TAIL}',
    frontLines: '{TAIL_LINES}',
    side: '{S_TAIL}',
    sideLines: '{S_TAIL_LINES}',
    back: '{B_TAIL}',
    backLines: '{B_TAIL_LINES}',
    shade: {{ front: '{SH_F}', side: '{SH_S}', back: '{SH_B}' }},
  }},
}};
""")
print('ok')
