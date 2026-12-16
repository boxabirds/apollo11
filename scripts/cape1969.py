"""Ground around Pad 39A as photographed on 27 December 1969.

Registers USDA frame CYS-1KK-113 (University of Florida Digital Collections,
U.S. Government work, public domain) to the present-day USGS orthoimagery
fetched by scripts/cape.mjs, takes the tone from the 1969 photograph and
the colour from the present-day image, and writes public/assets/world/
pad.webp and coast.webp. The Shuttle Landing Facility, opened in 1976, lies
outside the 1969 frame: it is painted out of the coast image by hand.

  uv run --with opencv-contrib-python-headless --with numpy python scripts/cape1969.py [preview-dir]

Needs scripts/inputs/world/{pad-utm.jpg,coast-utm.jpg,usda-1969-1kk-113.jp2} and cwebp.
"""
import subprocess,sys
import cv2
import numpy as np

SRC='scripts/inputs/world/'
OUT='public/assets/world/'
PAD_METRES=6144            # width of pad-utm.jpg, scripts/cape.mjs
COAST_METRES=81920
# Same ground points picked by eye in the 1969 frame and in pad-utm.jpg
# (pixels): pad 39A, pad 39B, the crawlerway fork, Complex 41, the road loop.
PICKS_1969=[(3555,1740),(2803,798),(2967,2354),(4496,3026),(4145,2551)]
PICKS_TODAY=[(2029,2011),(938,633),(1173,2867),(3433,3873),(2904,3184)]
# Features that were not there in July 1969 and fall outside or across the
# frame, in coast-utm.jpg pixels: runway centreline ends and half width,
# then its apron. Filled from the scrub a little to the north-east.
RUNWAY=((1147,1417),(1256,1603),11)
APRON=((1262,1573),15)
CLONE_OFFSET=(27,-16)
# Shadow of the Apollo 13 vehicle, its tower and the service structure on
# the pad that day, in pad pixels: polygon filled from its surroundings.
SHADOW=[(1983,1943),(2018,1926),(2070,1936),(2076,2080),(2038,2090),(2010,2068)]
# Picture area of the scanned frame, pixels: left, top, right, bottom.
FRAME=(170,290,5280,5250)
SAND=(0.0,6.0)             # Lab a,b of bare shell sand and concrete
CHROMA=1.3
WEBP_QUALITY='90'

def gradient(img):
    g=cv2.GaussianBlur(img.astype(np.float32),(0,0),2)
    return cv2.magnitude(cv2.Sobel(g,cv2.CV_32F,1,0),cv2.Sobel(g,cv2.CV_32F,0,1))

def register(old,today):
    """Homography from 1969 frame pixels to pad-utm pixels."""
    a,_=cv2.estimateAffinePartial2D(np.float32(PICKS_1969),np.float32(PICKS_TODAY),method=cv2.LMEDS)
    h=np.vstack([a,[0,0,1]])
    grey=cv2.cvtColor(today,cv2.COLOR_BGR2GRAY)
    # Coarse to fine. Roads, shores and canals are in the same place in
    # both; brightness is only loosely comparable, so the fine pass uses
    # edges. A step that moves the fit by more than a few percent in scale
    # has slipped and is dropped.
    for k,model,edges,blur in ((16,cv2.MOTION_EUCLIDEAN,False,2),(8,cv2.MOTION_AFFINE,False,1.5),(4,cv2.MOTION_AFFINE,True,1.5),(4,cv2.MOTION_HOMOGRAPHY,True,1)):
        size=(today.shape[1]//k,today.shape[0]//k)
        dn=np.diag([1/k,1/k,1.]);up=np.diag([k,k,1.])
        rough=cv2.warpPerspective(old,dn@h,size,flags=cv2.INTER_AREA)
        covered=cv2.warpPerspective(np.full(old.shape,255,np.uint8),dn@h,size)
        target=cv2.resize(grey,size,interpolation=cv2.INTER_AREA)
        f=(lambda x:gradient(x)) if edges else (lambda x:cv2.GaussianBlur(x.astype(np.float32),(0,0),blur))
        warp=np.eye(3 if model==cv2.MOTION_HOMOGRAPHY else 2,3,dtype=np.float32)
        try:
            _,warp=cv2.findTransformECC(f(target),f(rough),warp,model,
                (cv2.TERM_CRITERIA_EPS|cv2.TERM_CRITERIA_COUNT,400,1e-7),cv2.erode(covered,np.ones((9,9),np.uint8)),5)
        except cv2.error as e:
            print('ECC step skipped:',str(e).splitlines()[-1]);continue
        step=np.vstack([warp,[0,0,1]]) if warp.shape[0]==2 else warp
        # ECC maps target pixels to source pixels: invert for old -> today.
        move=up@np.linalg.inv(step)@dn
        if abs(np.sqrt(abs(np.linalg.det(move[:2,:2])))-1)>.06:print('ECC step rejected at 1/%d'%k);continue
        h=move@h
        print('1/%d %s'%(k,'edges' if edges else 'tone'),'scale',round(float(np.sqrt(abs(np.linalg.det(h[:2,:2])))),4))
    return h

def colourise(tone,today,valid):
    """Tone from 1969, colour from today, chroma edges snapped to 1969."""
    lab=cv2.cvtColor(today.astype(np.float32)/255,cv2.COLOR_BGR2Lab)
    L,a,b=cv2.split(lab)
    t=tone.astype(np.float32)
    # Match the old tone scale to today's lightness over the shared area.
    qs=np.linspace(0,100,33)
    src=np.percentile(t[valid],qs);dst=np.percentile(L[valid],qs)
    matched=np.interp(t,src,dst).astype(np.float32)
    guide=cv2.normalize(matched,None,0,1,cv2.NORM_MINMAX)
    radius=max(6,today.shape[0]//170)
    a=cv2.ximgproc.guidedFilter(guide,cv2.GaussianBlur(a,(0,0),radius),radius,1e-3)
    b=cv2.ximgproc.guidedFilter(guide,cv2.GaussianBlur(b,(0,0),radius),radius,1e-3)
    # Bright ground in the photograph is sand, shell or concrete whatever
    # stands there now.
    bare=np.clip((matched-72)/14,0,1)
    a=a*(1-bare)+SAND[0]*bare;b=b*(1-bare)+SAND[1]*bare
    # Panchromatic film leaves the scrub paler than it is: restore some colour.
    a*=CHROMA;b*=CHROMA
    out=cv2.cvtColor(cv2.merge([matched,a,b]),cv2.COLOR_Lab2BGR)
    return np.clip(out*255,0,255)

def place(old,h,today,metres,centre_scale):
    """Warp the frame into an image of the given ground width about the pad."""
    n=today.shape[0]
    s=centre_scale
    # pad-utm pixel -> this image's pixel, both centred on the pad.
    to=np.array([[s,0,n/2-s*PAD_PIXELS/2],[0,s,n/2-s*PAD_PIXELS/2],[0,0,1]])
    m=to@h
    tone=cv2.warpPerspective(old,m,(n,n),flags=cv2.INTER_AREA if s<1 else cv2.INTER_CUBIC)
    # Leave out the film border, its lettering and the fiducial notches.
    frame=np.zeros(old.shape,np.uint8)
    x0,y0,x1,y1=FRAME
    frame[y0:y1,x0:x1]=255
    inside=cv2.warpPerspective(frame,m,(n,n))
    return tone,inside

def write(name,bgr,preview):
    png='/tmp/'+name+'-1969.png'
    cv2.imwrite(png,bgr.astype(np.uint8))
    subprocess.run(['cwebp','-quiet','-q',WEBP_QUALITY,png,'-o',OUT+name+'.webp'],check=True)
    if preview:cv2.imwrite(preview+'/'+name+'.jpg',cv2.resize(bgr.astype(np.uint8),(1400,1400),interpolation=cv2.INTER_AREA))

preview=sys.argv[1] if len(sys.argv)>1 else ''
old=cv2.imread(SRC+'usda-1969-1kk-113.jp2',cv2.IMREAD_GRAYSCALE)
pad=cv2.imread(SRC+'pad-utm.jpg');coast=cv2.imread(SRC+'coast-utm.jpg')
PAD_PIXELS=pad.shape[0]
# Even out the scan before anything else.
old=cv2.createCLAHE(clipLimit=1.6,tileGridSize=(8,8)).apply(old)
old=cv2.addWeighted(old,1.5,cv2.GaussianBlur(old,(0,0),1.6),-.5,0)
h=register(old,pad)
print('1969 frame to pad-utm pixels:\n',np.round(h,5))

tone,inside=place(old,h,pad,PAD_METRES,1)
if inside.min()==0:print('pad image not fully covered:',round(float((inside==0).mean())*100,2),'% keeps today\'s imagery')
mask=np.zeros(tone.shape,np.uint8);cv2.fillPoly(mask,[np.int32(SHADOW)],255)
tone=cv2.inpaint(tone,cv2.dilate(mask,np.ones((9,9),np.uint8)),12,cv2.INPAINT_TELEA)
valid=inside>0
then=colourise(tone,pad,valid)
w=cv2.GaussianBlur(cv2.erode(inside,np.ones((41,41),np.uint8)).astype(np.float32)/255,(0,0),14)[...,None]
write('pad',then*w+pad*(1-w),preview)

scale=PAD_METRES/PAD_PIXELS/(COAST_METRES/coast.shape[0])
tone,inside=place(old,h,coast,COAST_METRES,scale)
valid=inside>0
then=colourise(tone,coast,valid)
w=cv2.GaussianBlur(cv2.erode(inside,np.ones((13,13),np.uint8)).astype(np.float32)/255,(0,0),5)[...,None]
merged=then*w+coast*(1-w)
gone=np.zeros(coast.shape[:2],np.uint8)
cv2.line(gone,RUNWAY[0],RUNWAY[1],255,2*RUNWAY[2]);cv2.circle(gone,APRON[0],APRON[1],255,-1)
shift=np.float32([[1,0,-CLONE_OFFSET[0]],[0,1,-CLONE_OFFSET[1]]])
donor=cv2.warpAffine(merged,shift,(coast.shape[1],coast.shape[0]),borderMode=cv2.BORDER_REFLECT)
w=cv2.GaussianBlur(gone.astype(np.float32)/255,(0,0),2.5)[...,None]
write('coast',donor*w+merged*(1-w),preview)
