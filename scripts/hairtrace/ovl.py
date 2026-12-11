import cv2, numpy as np, os
ST=os.environ.get('STYLE','f07'); KBo=float(os.environ.get('KB','0'))
KH=0.74; chin=53.5-(53.8-29.5)*0.86; P=40  # 描画は 40px/単位
U=20  # 比較画像: 20px/頭の単位, 範囲 x0..40, y0..50
def pw(lm, Y):
    r=[a for a,b in lm]; o=[b for a,b in lm]; return np.interp(Y,o,r,left=-99,right=-99)
cfg={
 'front': dict(y=[(40,6.2),(299,20.3),(485,28.6),(549,44)], x=[(0,11.6-150*0.06*0.68),(150,11.6),(430,28.4),(640,28.4+210*0.06*0.68)], dx=0),
 'side': dict(y=[(46,6.2),(297,20.3),(476,28.4),(546,44)], x=[(640,29.8-548*0.06),(0,29.8+92*0.06)], dx=-2.4),
 'back': dict(y=[(40,6.2),(299,20.3),(485,28.6),(549,44)], x=[(0,20-296*0.06),(640,20+344*0.06)], dx=0),
}
rows=[]
for v,c in cfg.items():
    ref=cv2.imread(f'tr/{ST}/{v}.png',0)
    ref[int(os.environ.get('CUT','555')):]=255
    if v=='front': ref[:60,:130]=255
    ref[:30]=255
    our=cv2.imread(f'tr/our_{v}.png')
    if KBo: c=dict(c, y=[(40,6.2),(299,20.3),(485,28.6),(640,28.6+155*KBo)])
    Y,X=np.mgrid[0:50*U,0:40*U].astype(np.float32)/U
    # 参考
    xs=sorted(c['x'],key=lambda t:t[1]); ry=pw(c['y'],Y[:,0]); rx=pw(xs,X[0])
    mx=np.tile(rx,(Y.shape[0],1)).astype(np.float32); my=np.tile(ry[:,None],(1,X.shape[1])).astype(np.float32)
    rw=cv2.remap(ref,mx,my,cv2.INTER_LINEAR,borderValue=255)
    # 自分の絵（頭の座標 → 描画）
    cx=(20+(X+c['dx']-20)*KH)*P; cy=(chin+(Y-28.6)*KH)*P
    ow=cv2.remap(our,cx.astype(np.float32),cy.astype(np.float32),cv2.INTER_LINEAR,borderValue=(255,255,255))
    a=(255-rw.astype(np.float32))/255.0
    comp=ow.astype(np.float32)*0.55+255*0.45
    red=np.array([40,40,230],np.float32)
    comp=comp*(1-a[...,None])+red*a[...,None]
    refonly=cv2.cvtColor(rw,cv2.COLOR_GRAY2BGR)
    rows.append(np.hstack([refonly,ow,comp.astype(np.uint8)]))
img=np.vstack(rows)
cv2.imwrite(f'tr/overlay_{ST}.png',cv2.resize(img,None,fx=0.5,fy=0.5,interpolation=cv2.INTER_AREA))
