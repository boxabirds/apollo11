"""Ground around Pad 39A as photographed on 27 December 1969.

Registers USDA frame CYS-1KK-113 (University of Florida Digital Collections,
U.S. Government work, public domain) to the present-day USGS orthoimagery
fetched by scripts/cape.mjs, takes the tone from the 1969 photograph and
what stands where in colour from the present-day image, and writes
public/assets/world/pad.webp and coast.webp. Colours are those of launch
photographs from July 1969. Water is coded blue over green, which
src/gpu/cape.wgsl reads, and nothing else is. The vehicle that stood on Pad
39A that December is replaced by the middle of the empty Pad 39B. The Shuttle Landing Facility, opened in 1976, lies
outside the 1969 frame: it is painted out of the coast image by hand.

  uv run --with opencv-contrib-python-headless --with numpy python scripts/cape1969.py [preview-dir]

Needs scripts/inputs/world/{pad-utm.jpg,coast-utm.jpg,usda-1969-1kk-113.jp2} and cwebp.
"""
import subprocess,sys,tempfile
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
# The Apollo 13 vehicle, its tower and the service structure threw a long
# shadow over Pad 39A that day. Pad 39B, built to the same plan, stood empty in
# the same frame: its middle replaces the ground under the shadow. Centre of each pad in pad pixels, from
# the trench's axis and south mouth, and the outline copied about the centre.
CENTRE_39A=(2041.4,2059.3)
CENTRE_39B=(945.8,666.3)
EMPTY=[(-44,-118),(52,-118),(56,-50),(50,38),(-42,38),(-48,-45)]
# Canal between the pad and the beach, too narrow and shadowed to find by its
# smoothness: middle and half width, pad map pixels, read from the frame.
CANAL_LINE=[(2160,1628),(2262,1738),(2328,1817),(2356,1859),(2384,1978),(2400,2070),(2419,2167)]
CANAL_HALF=7
# Shadows on 39A of things that were not there in July, same axes, with a
# margin: painted over from their surroundings.
STAINS=[((-54,-104),(17,46))]
GRASS_BESIDE=-250          # pixels to the east, plain mown grass
EMPTY_BLEND=5              # pixels over which the copy joins its surroundings
# Picture area of the scanned frame, pixels: left, top, right, bottom.
FRAME=(170,290,5280,5250)
# Colour of the ground, Lab a and b, measured in 69-HC-717 (Pad 39A, summer
# 1969) less the +3 in a that the film shows on bare concrete. Grass inside
# the fence is olive to brown, the scrub outside greyer. b grows with L.
SAND=(0.6,7.0)             # bare shell sand and concrete
GRASS=(-3.2,.44)           # a, and b as a share of L
GREENER=.42                # how much of today's local differences in a and b is kept
# Water is coded by hue for src/gpu/cape.wgsl, which draws it: no land here is
# bluer than it is green.
WATER=(1.0,-17.0)
WATER_FINE=(1.5,54,9000)   # most local deviation of L on open water, its most L, smallest pool in m2
WATER_COARSE=(.95,50,500000)
WATER_ROUGH_1969=2.3
CANAL,CANAL_TODAY=30,24     # L under which it is water however narrow, 1969 and today
WATER_BRIGHT_1969=62
WATER_MAP_METRES=10        # coarser maps than this use the smallest windows
PAD_RADIUS=470             # m: mown ground inside a pad's road is as smooth as water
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

def natural(L,a,b,bare):
    """Summer 1969 colour for land: today's hue only as local variation."""
    wide=max(8,L.shape[0]//40)
    da=a-cv2.GaussianBlur(a,(0,0),wide);db=b-cv2.GaussianBlur(b,(0,0),wide)
    ga=GRASS[0]+GREENER*da;gb=GRASS[1]*np.clip(L,0,55)+GREENER*db
    return ga*(1-bare)+SAND[0]*bare,gb*(1-bare)+SAND[1]*bare

def roughness(L,near,wide):
    mean=cv2.GaussianBlur(L,(0,0),near)
    return np.sqrt(np.maximum(0,cv2.GaussianBlur((L-mean)**2,(0,0),wide)))

def lagoon(then,today,inside,metres,dry):
    """Open inland water, 0 to 1. It is smooth in today's image and in 1969's,
    where one was taken, and neither is bright. Plant cover is rough in both."""
    fine=metres<WATER_MAP_METRES
    near,wide=(4.5/metres,9/metres) if fine else (1.,1.6)
    now=roughness(today,near,wide)
    old=np.where(inside>0,roughness(then,near,wide),0)
    limit,bright,area=WATER_FINE if fine else WATER_COARSE
    flat=((now<limit)|((now<limit*.6)&(today<bright+8)))&(old<WATER_ROUGH_1969)&(today<bright+8*(now<limit*.6))&((then<WATER_BRIGHT_1969)|(inside==0))&(dry==0)
    # Canals and borrow pits are near black, and too narrow for the window.
    if fine:flat|=(cv2.GaussianBlur(then,(0,0),2)<CANAL)&(cv2.GaussianBlur(today,(0,0),2)<CANAL_TODAY)&(dry==0)
    k=np.ones((3,3) if fine else (5,5),np.uint8)
    n,label,stats,_=cv2.connectedComponentsWithStats(cv2.morphologyEx(flat.astype(np.uint8),cv2.MORPH_OPEN,k))
    m=(stats[:,cv2.CC_STAT_AREA]*metres**2>area)[label]&(label>0)
    # The roughness window eats the margin of each pool: give it back.
    grow=max(1,round(9/metres)) if fine else 2
    m=cv2.dilate(m.astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*grow+1,2*grow+1)))
    m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((5,5),np.uint8))
    return cv2.GaussianBlur(m.astype(np.float32),(0,0),.8)

def waterline(L,metres,bright,run,rows):
    """East edge of the beach in each row, metres east of the image centre: the
    first ground from the open sea that is brighter than it for `run` pixels."""
    n=L.shape[0];on=(L>bright).astype(np.float32)
    kept=cv2.erode(on,np.ones((1,run),np.uint8),borderValue=0)
    # The last bright run in the row, by its east end.
    last=np.where(kept.any(1),n-1-np.argmax(kept[:,::-1],axis=1)+run//2,np.nan)
    pad_=rows//2;q=np.pad(last,pad_,mode='edge')
    return np.array([np.nanmedian(q[i:i+rows]) for i in range(n)])*metres-n*metres/2

def colourise(tone,today,valid,metres):
    """Tone from 1969, hue of the ground in 1969, local variation from today."""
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
    return matched,a,b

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
    png=tempfile.gettempdir()+'/'+name+'-1969.png'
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

def finish(L,a,b,wet):
    # Bright ground in the photograph is sand, shell or concrete whatever
    # stands there now.
    bare=np.clip((L-66)/12,0,1)
    a,b=natural(L,a,b,bare)
    a=a*(1-wet)+WATER[0]*wet;b=b*(1-wet)+WATER[1]*wet
    return np.clip(cv2.cvtColor(cv2.merge([L.astype(np.float32),a.astype(np.float32),b.astype(np.float32)]),cv2.COLOR_Lab2BGR)*255,0,255)

def pads(size,metres):
    m=np.zeros((size,size),np.uint8)
    for c in (CENTRE_39A,CENTRE_39B):
        at=[(v-PAD_PIXELS/2)*PAD_METRES/PAD_PIXELS/metres+size/2 for v in c]
        cv2.circle(m,[round(v) for v in at],round(PAD_RADIUS/metres),255,-1)
    return m

OPEN_SEA=34                # L of deep water
SHORE_STEP=640             # m between the nodes of the waterline in src/gpu/cape.wgsl
def sea(wet,line,metres):
    n=wet.shape[0];x=(np.arange(n)+.5)*metres-n*metres/2
    return np.maximum(wet,np.clip((x[None]-line[:,None])/(2*metres)+.5,0,1).astype(np.float32))

def ground(image,metres,s,mend=None):
    """L, a, b of the ground with the 1969 frame laid over today's image."""
    n=image.shape[0]
    tone,inside=place(old,h,image,metres*n,s)
    if mend:tone=mend(tone)
    L,a,b=colourise(tone,image,inside>0,metres)
    lab=cv2.cvtColor(image.astype(np.float32)/255,cv2.COLOR_BGR2Lab)
    edge=max(3,int(60/metres));edge+=1-edge%2
    w=cv2.GaussianBlur(cv2.erode(inside,np.ones((edge,edge),np.uint8)).astype(np.float32)/255,(0,0),max(2,edge/3))
    wet=lagoon(L,lab[...,0],inside,metres,pads(n,metres))
    mix=[p*w+q*(1-w) for p,q in zip((L,a,b),cv2.split(lab))]
    return *mix,wet,inside

def empty_pad(tone):
    """Lay the middle of the empty Pad 39B over the vehicle's shadow on 39A."""
    move=np.float32([[1,0,CENTRE_39A[0]-CENTRE_39B[0]],[0,1,CENTRE_39A[1]-CENTRE_39B[1]]])
    twin=cv2.warpAffine(tone,move,(tone.shape[1],tone.shape[0]))
    mask=np.zeros(tone.shape,np.uint8)
    cv2.fillPoly(mask,[np.int32([(x+CENTRE_39A[0],y+CENTRE_39A[1]) for x,y in EMPTY])],255)
    w=cv2.GaussianBlur(mask.astype(np.float32)/255,(0,0),EMPTY_BLEND)
    tone=np.clip(tone*(1-w)+twin*w,0,255).astype(np.uint8)
    for (x,y),(wide,high) in STAINS:
        spot=np.zeros(tone.shape,np.uint8)
        cv2.ellipse(spot,(round(x+CENTRE_39A[0]),round(y+CENTRE_39A[1])),(wide,high),0,0,360,255,-1)
        # Grass like that beside it, moved over whole.
        beside=np.roll(tone,GRASS_BESIDE,axis=1)
        w=cv2.GaussianBlur(spot.astype(np.float32)/255,(0,0),EMPTY_BLEND)
        tone=np.clip(tone*(1-w)+beside*w,0,255).astype(np.uint8)
    return tone

L,a,b,wet,inside=ground(pad,PAD_METRES/PAD_PIXELS,1,empty_pad)
if inside.min()==0:print('pad image not fully covered:',round(float((inside==0).mean())*100,2),'% keeps today\'s imagery')
step=PAD_METRES/PAD_PIXELS
near_line=waterline(cv2.GaussianBlur(L.astype(np.float32),(0,0),4),step,66,6,301)
wet=sea(wet,near_line,step)
canal=np.zeros(wet.shape,np.uint8)
cv2.polylines(canal,[np.int32(CANAL_LINE)],False,255,2*CANAL_HALF)
wet=np.maximum(wet,cv2.GaussianBlur(canal.astype(np.float32)/255,(0,0),1.2))
write('pad',finish(L,a,b,wet),preview)
near=np.dstack([L,a,b,wet]).astype(np.float32)

metres=COAST_METRES/coast.shape[0]
L,a,b,wet,inside=ground(coast,metres,PAD_METRES/PAD_PIXELS/metres)
gone=np.zeros(coast.shape[:2],np.uint8)
cv2.line(gone,RUNWAY[0],RUNWAY[1],255,2*RUNWAY[2]);cv2.circle(gone,APRON[0],APRON[1],255,-1)
shift=np.float32([[1,0,-CLONE_OFFSET[0]],[0,1,-CLONE_OFFSET[1]]])
layers=np.dstack([L,a,b]).astype(np.float32)
donor=cv2.warpAffine(layers,shift,(coast.shape[1],coast.shape[0]),borderMode=cv2.BORDER_REFLECT)
w=cv2.GaussianBlur(gone.astype(np.float32)/255,(0,0),2.5)[...,None]
layers=donor*w+layers*(1-w)
# The middle of the coast map is the pad map, reduced: no step between them.
small=round(PAD_METRES/metres);at=(coast.shape[0]-small)//2
inner=cv2.resize(near,(small,small),interpolation=cv2.INTER_AREA)
fade=np.zeros((small,small),np.float32);rim=max(2,small//16);fade[rim:-rim,rim:-rim]=1
fade=cv2.GaussianBlur(fade,(0,0),rim/2)[...,None]
part=(slice(at,at+small),slice(at,at+small))
layers[part]=inner[...,:3]*fade+layers[part]*(1-fade)
wet[part]=inner[...,3]*fade[...,0]+wet[part]*(1-fade[...,0])
today=cv2.cvtColor(coast.astype(np.float32)/255,cv2.COLOR_BGR2Lab)[...,0]
# The imagery ends in white offshore.
nothing=cv2.dilate((today>96).astype(np.uint8),np.ones((9,9),np.uint8))
nothing=cv2.morphologyEx(nothing,cv2.MORPH_OPEN,np.ones((99,99),np.uint8))
today[nothing>0]=0
far_line=waterline(cv2.GaussianBlur(today,(0,0),.8),metres,57,2,7)
nodes=[]
for south in range(-COAST_METRES//2,COAST_METRES//2+1,SHORE_STEP):
    far=np.interp(south,(np.arange(len(far_line))+.5)*metres-COAST_METRES/2,far_line)
    close=np.interp(south,(np.arange(PAD_PIXELS)+.5)*step-PAD_METRES/2,near_line)
    k=np.clip((abs(south)-2400)/1200,0,1)
    nodes.append(round(float(far*k+close*(1-k))))
nodes=[int(np.median(nodes[max(0,i-1):i+2])) if abs(i-len(nodes)/2)>4 else v for i,v in enumerate(nodes)]
print('waterline, metres east of the map centre, every',SHORE_STEP,'m from north to south:\n',nodes)
wet=sea(wet,np.interp((np.arange(len(far_line))+.5)*metres-COAST_METRES/2,np.arange(len(nodes))*SHORE_STEP-COAST_METRES/2,nodes),metres)
# Open sea past the imagery, and a soft edge to it: the tone carries shoals
# to the shader and must not carry the outline of a mosaic.
w=cv2.GaussianBlur(cv2.dilate(nothing,np.ones((61,61),np.uint8)).astype(np.float32),(0,0),14)
layers[...,0]=layers[...,0]*(1-w)+OPEN_SEA*w
write('coast',finish(*cv2.split(layers),wet),preview)
