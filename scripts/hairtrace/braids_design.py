"""おさげ（手で設計、参考 F04）: まん中で分けて、耳の下で左右に三つ編み。編み目は左右の縁に互い違いのふくらみ。
三つ編みは肩の前へ下り、先を結んで小さな毛先。作り方は docs/hair-howto.md の「B. 手で設計する」。"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from design import shape, flow, M, bang_shadow, braid, f

# ---------------- 正面 ----------------
BANG=[(28.9,20.8,'c'),
      (27.7,22.0,'c'),(26.8,19.8,'c'),(25.3,21.4,'c'),(24.2,19.6,'c'),(22.5,21.2,'c'),(21.4,19.2,'c'),
      (20.0,20.6,'c'),(18.6,19.2,'c'),(17.5,21.2,'c'),(15.8,19.6,'c'),(14.7,21.4,'c'),(13.2,19.8,'c'),(12.3,22.0,'c'),
      (11.1,20.8,'c')]
# 右半分: 耳の下まで下りて三つ編みへ（三つ編みの付け根は房の部品が描く）
RIGHT=[(20,5.0,'s'),(25.4,5.6,'s'),(29.2,7.8,'s'),(31.0,11.4,'s'),(31.4,15.4,'s'),(31.2,19.6,'s'),(30.9,22.6,'s'),
       (30.4,24.9,'c'),                                                      # 編み始め（鼻の高さ）
       (29.3,24.3,'s'),(28.7,22.9,'s'),(28.9,21.6,'s')]
FRONT=shape([RIGHT[0]]+RIGHT[1:-1]+[BANG[0],'BANG',BANG[-1]]+M(RIGHT[1:-1])[::-1])
SHADOW=bang_shadow(BANG)
fl=[]
for s_ in (1,-1):
    X=lambda x: 20+s_*(x-20)
    fl.append(flow((X(24.6),6.6),(X(29.4),9.0),(X(30.6),15),(X(30.0),24.4),(0.4,0.97)))
fl.append(flow((20,6.4),(20,8.4),(20,10.4),(20,12.4),(0,1),tap=(1,1),w=0.26))   # 分け目
FRONT_LINES=' '.join(fl)
B_F=((30.3,23.0),(31.8,28.4),(31.8,35.4),(31.0,40.6))
TAIL,TAIL_LINES,END_F=braid(*B_F,n=5)

# ---------------- 横（右向き。手前の三つ編みは頭の上） ----------------
BANG_S=[(21.2,20.6,'c'),(22.6,21.8,'c'),(23.4,19.4,'c'),(24.8,21.2,'c'),(25.8,19.2,'c'),(27.2,20.9,'c'),(28.2,19.4,'c'),(29.5,20.6,'c')]
SIDE=shape([(29.2,15.2,'s'),(28.0,9.8,'s'),(24.6,6.4,'s'),(19.0,5.0,'s'),(13.2,6.0,'s'),(8.6,9.2,'s'),(6.0,13.8,'s'),
            (5.6,18.6,'s'),(6.4,22.6,'s'),(8.4,25.4,'s'),(10.8,26.6,'c'),                  # 後頭部 → 編み始めへまとまる
            (13.2,25.2,'s'),(15.6,23.6,'s'),(17.6,22.8,'s'),
            (18.4,25.0,'s'),(18.6,27.4,'c'),(19.6,26.6,'s'),(20.4,24.6,'s'),(20.8,22.6,'s')]+[BANG_S[0],'BANG',BANG_S[-1]]+[(29.8,18.0,'s')])
sl=[]
for sx,sy in [(17.4,7.0),(12.6,8.6),(8.8,12.4)]:
    sl.append(flow((sx,sy),(sx-3,sy+5),(10.8,20),(12.2,25.2),(0.2,0.9)))
SIDE_LINES=' '.join(sl)
S_TAIL,S_TAIL_LINES,END_S=braid((12.0,24.2),(13.8,29.4),(14.8,35.4),(14.6,40.4),n=5)

# ---------------- 後ろ ----------------
HALF=[(20,5.0,'s'),(26.0,5.8,'s'),(29.8,8.6,'s'),(31.6,12.4,'s'),(31.8,17,'s'),(31.2,21.6,'s'),(30.2,25.2,'s'),
      (29.0,27.6,'c'),(27.0,26.4,'s'),(24.6,25.2,'s'),(22.2,24.6,'s'),(20,24.0,'c')]     # 左右に分けて、うなじはまん中が見える
BACK=shape(HALF[:-1]+[HALF[-1]]+M(HALF[1:-1])[::-1])
bl=[]
for y in (6.4,9.6,12.8,16.0,19.2,22.0):
    bl.append(flow((20,y),(20,y+0.8),(20,y+1.6),(20,y+2.2),tap=(1,1),w=0.28))
for s_ in (1,-1):
    X=lambda x: 20+s_*(x-20)
    for x0,y0 in ((20.8,8.0),(20.8,13.6),(20.8,19.2)):
        bl.append(flow((X(x0),y0),(X(25),y0+1.6),(X(28.4),y0+(26-y0)*0.6),(X(28.6),26.2),(0.1,0.92)))
BACK_LINES=' '.join(bl)
B_TAIL,B_TAIL_LINES,END_B=braid((28.4,25.0),(29.4,30),(29.6,35.8),(29.2,40.4),n=5)

e=lambda p: f'{f(float(p[0]))}, {f(float(p[1])+0.2)}'
open('/home/user/rimpocket/src/view/art/pawn2/hairBraids.ts','w').write(f"""// おさげ（手で設計、参考 F04）。scripts/hairtrace/braids_design.py で作る
// まん中で分けて、耳の下で左右に三つ編み。編み目は左右の縁に互い違いのふくらみ、先を結んで小さな毛先
export const BRAIDS = {{
  front: '{FRONT}',
  frontLines: '{FRONT_LINES}',
  bangF: [{BANG[0][0]}, {BANG[0][1]}, {BANG[-1][0]}, {BANG[-1][1]}] as [number, number, number, number],
  bangS: [{BANG_S[0][0]}, {BANG_S[0][1]}, {BANG_S[-1][0]}, {BANG_S[-1][1]}] as [number, number, number, number],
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
    tieFront: [{e(END_F)}, 0] as [number, number, number],
    tieSide: [{e(END_S)}, 0] as [number, number, number],
    tieBack: [{e(END_B)}, 0] as [number, number, number],
    tieScale: 0.8,
    shade: {{
      front: 'M31.0 24 C32.2 30 32.2 35 31.6 46 L40 46 L40 24 Z',
      side: 'M14.0 22 C15.4 28 15.6 33 15.4 46 L20 46 L20 22 Z',
      back: 'M29.2 24 C30.2 30 30.2 35 29.8 46 L40 46 L40 24 Z',
    }},
  }},
}};
""")
print('ok')
