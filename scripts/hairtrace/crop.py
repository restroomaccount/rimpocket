import cv2, sys, os
SHEET=os.environ.get('SHEET','/root/.claude/uploads/60f1ace2-631d-5b80-a0cd-2b2ded868448/1b2f03a5-image.jpg')
# 髪型表のマス（左上の位置）。正面・横・後ろはマスの中の決まった位置
CELLS={'f07':(293,440),'f06':(37,440),'f02':(293,340)}
OFF={'front':11,'side':89,'back':163}
st=sys.argv[1]; x0,y0=CELLS[st]
im=cv2.imread(SHEET, cv2.IMREAD_GRAYSCALE)
os.makedirs(f'tr/{st}',exist_ok=True)
for k,dx in OFF.items():
    c=im[y0+10:y0+88,x0+dx:x0+dx+80]
    c=cv2.resize(c,None,fx=8,fy=8,interpolation=cv2.INTER_CUBIC)
    cv2.imwrite(f'tr/{st}/{k}.png',c)
