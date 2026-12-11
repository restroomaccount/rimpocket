import cv2, numpy as np, json, sys
st=sys.argv[1]; CUT=int(sys.argv[2]) if len(sys.argv)>2 else 555
from skimage.morphology import skeletonize
res={}
for k in ['front','side','back']:
    g=cv2.imread(f'tr/{st}/{k}.png',0); g[CUT:]=255
    if k=='front': g[:60,:130]=255
    m=(g<175)
    m=cv2.morphologyEx(m.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))>0
    sk=skeletonize(m)
    H,W=sk.shape
    pts=set(zip(*np.nonzero(sk)))
    def nb(p):
        y,x=p; return [(y+dy,x+dx) for dy in(-1,0,1) for dx in(-1,0,1) if (dy or dx) and (y+dy,x+dx) in pts]
    deg={p:len(nb(p)) for p in pts}
    seen=set(); paths=[]
    # walk from endpoints / junctions
    starts=[p for p in pts if deg[p]!=2]+list(pts)
    for s in starts:
        for q in nb(s):
            if (s,q) in seen or (q,s) in seen: continue
            path=[s,q]; seen.add((s,q)); prev,cur=s,q
            while deg[cur]==2:
                nx=[r for r in nb(cur) if r!=prev]
                if not nx: break
                r=nx[0]
                if (cur,r) in seen: break
                seen.add((cur,r)); path.append(r); prev,cur=cur,r
            if len(path)>6: paths.append([(int(x),int(y)) for y,x in path])
    # also thickness: distance transform
    dt=cv2.distanceTransform(m.astype(np.uint8),cv2.DIST_L2,3)
    res[k]=[{'pts':p,'w':float(np.mean([dt[y,x] for x,y in p]))*2} for p in paths]
    out=np.full((H,W,3),255,np.uint8)
    rng=np.random.default_rng(3)
    for i,p in enumerate(res[k]):
        c=tuple(int(v) for v in rng.integers(0,200,3))
        cv2.polylines(out,[np.array(p['pts'])],False,c,2)
        x,y=p['pts'][len(p['pts'])//2]; cv2.putText(out,str(i),(x+3,y),cv2.FONT_HERSHEY_SIMPLEX,0.4,c,1)
    cv2.imwrite(f'tr/{st}/{k}_sk.png',out)
json.dump(res,open(f'tr/{st}/skel.json','w'))
for k in res: print(k,len(res[k]))
