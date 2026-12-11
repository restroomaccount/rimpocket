import cv2, numpy as np
im=cv2.imread('/root/.claude/uploads/60f1ace2-631d-5b80-a0cd-2b2ded868448/1b2f03a5-image.jpg', cv2.IMREAD_GRAYSCALE)
boxes={'front':(304,450,384,528),'side':(382,450,462,528),'back':(456,450,536,528)}
for k,(x0,y0,x1,y1) in boxes.items():
    c=im[y0:y1,x0:x1]
    c=cv2.resize(c,None,fx=8,fy=8,interpolation=cv2.INTER_CUBIC)
    cv2.imwrite(f'tr/{k}.png',c)
