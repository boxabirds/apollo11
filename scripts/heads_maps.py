# The skin layers of detailMap, for scripts/heads.py --maps. All heads share one
# unwrapping, so these are drawn once:
#   skin-detail.webp  red and green: slope of pores and fine lines; blue: dark
#                     specks, which are pores, or whiskers where the beard grows
#   skin-colour.webp  colour relative to the cheek, a quarter for each of the crew from his own photographs,
#                     the last for four skins of others
#   skin-lines.webp   red and green: slope of wrinkles, laid out the same way; blue: beard, or for the crew hair on the scalp
# The colours are MakeHuman's CC0 skins (scripts/heads_source.py), evened out, and for the crew NASA's
# photographs over them (scripts/heads_photo.py).
import numpy as np
from PIL import Image
from scipy.interpolate import LinearNDInterpolator,NearestNDInterpolator
from scipy.ndimage import gaussian_filter,map_coordinates
from scipy.spatial import cKDTree
import heads as H
SIDE=1806           # pixels, as a layer of detailMap
SLOPE=.35           # m of height per unit of the map at full red or green
HEADROOM=3.         # brightest colour kept, over the cheek
rng=np.random.default_rng(1969)
shape=H.built.get('commander') or H.Head('commander')
p,_,n,f,c,fc=shape.surface(2)
uv=np.zeros((len(p),2));uv[f]=H.chart(c)[fc]
def paint(side):
    """Where on the head each pixel lies, m."""
    y,x=np.mgrid[0:side,0:side];at=np.c_[(x.ravel()+.5)/side,(y.ravel()+.5)/side]
    used=np.unique(f)
    out=LinearNDInterpolator(uv[used],p[used])(at);gap=np.isnan(out[:,0])
    out[gap]=NearestNDInterpolator(uv[used],p[used])(at[gap])
    return out.reshape(side,side,3)
smooth=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def zones(q):
    x,y,z=abs(q[...,0]),q[...,1],q[...,2]
    bearing=np.arctan2(x,z-.005) # 0 ahead, pi behind
    lips=np.exp(-((x/.025)**4+((y-.1105)/.0085)**4))*smooth(.06,.08,z)
    # The beard: jaw, chin and lip, up to a line from the mouth to the sideburn.
    line=.106+.046*smooth(.45,1.45,bearing)+.032*np.exp(-(x/.022)**2)
    beard=smooth(.017,-.016,y-line)*smooth(1.75,1.45,bearing)*smooth(.03,.055,y)*(1-lips)
    beard*=1-.7*np.exp(-((x/.005)**2+((y-.095)/.004)**2))
    hairline=.232-.115*smooth(.55,1.35,bearing)-.05*smooth(1.5,2.2,bearing)
    scalp=smooth(-.01,.035,y-hairline)*smooth(.3,.8,bearing+smooth(.2,.24,y))
    nose=np.exp(-((x/.019)**2+((y-.14)/.022)**2))*smooth(.09,.105,z)
    cheek=np.exp(-(((x-.036)/.025)**2+((y-.14)/.03)**2))*smooth(.03,.06,z)
    brow=np.exp(-((y-.226)/.03)**2)*smooth(1.2,.6,bearing)
    return dict(lips=lips,beard=beard,scalp=scalp,nose=nose,cheek=cheek,brow=brow)
def slopes(h):
    """Slope of a height map in m, per unit of the map, as red and green."""
    k=h.shape[0];gx=(np.roll(h,-1,1)-np.roll(h,1,1))*k/2;gy=(np.roll(h,-1,0)-np.roll(h,1,0))*k/2
    return .5+.5*np.clip(gx/SLOPE,-1,1),.5+.5*np.clip(gy/SLOPE,-1,1)
def save(name,channels,quality):
    image=(np.clip(np.stack(channels,-1),0,1)*255).round().astype('u1');out=H.models/(name+'.webp')
    Image.fromarray(image).save(out,quality=quality,method=6);print(name,image.shape,out.stat().st_size//1024,'KiB')

# Fine relief, m. Pores sit at random with a least spacing, and the lattice of
# fine lines runs between them. Sizes are estimates from close-up photographs of faces.
place=paint(SIDE);z=zones(place)
step=np.linalg.norm(np.roll(place,-1,1)-place,axis=-1);tall=np.linalg.norm(np.roll(place,-1,0)-place,axis=-1)
step,tall=[np.clip(gaussian_filter(np.minimum(a,.001),6),.00008,.0008) for a in (step,tall)]
def dots(per_mm2,radius,keep):
    """Round marks of a radius in m, at a density where keep is the chance each is there."""
    area=step*tall*1e6;chance=np.clip(per_mm2*area*keep,0,.5)
    j,i=np.nonzero(rng.random((SIDE,SIDE))<chance);out=np.zeros((SIDE,SIDE))
    size=radius*rng.uniform(.65,1.35,len(i));deep=rng.uniform(.5,1,len(i))
    dx,dy=rng.uniform(-.5,.5,(2,len(i)))
    reach=4
    for b in range(-reach,reach+1):
        for a in range(-reach,reach+1):
            y=np.clip(j+b,0,SIDE-1);x=np.clip(i+a,0,SIDE-1)
            d=((a-dx)*step[j,i])**2+((b-dy)*tall[j,i])**2
            np.maximum.at(out,(y,x),deep*np.exp(-d/size**2))
    return out
noise=lambda s:(lambda g:g/g.std())(gaussian_filter(rng.standard_normal((SIDE,SIDE)),s,mode='wrap'))
open_=np.clip(.25+1.*z['nose']+.75*z['cheek']+.35*z['brow'],0,1)*(1-z['lips'])*(1-.6*z['scalp'])
pores=dots(1.1,.00020,open_)
fuzz=dots(3.,.00012,(1-z['lips'])*.8)
ridged=lambda s:1-abs(noise(s)) # creases where a smooth field crosses zero
lattice=np.clip(ridged(2.2),-.5,1)+.7*np.clip(ridged(1.4),-.5,1)
lipline=np.clip(1-abs(gaussian_filter(rng.standard_normal((SIDE,SIDE)),(5,1.2)))*22,-1,1)
relief=-.000085*pores-.000014*fuzz-.000009*lattice*(1-z['lips'])-.00004*lipline*z['lips']+.00003*noise(7)
# A beard grows in clumps: thick on lip, chin and jaw, thin on the cheek and at the
# sides of the lower lip. The follicles are marks of their own, apart from the shadow.
clump=np.clip(.75+.22*noise(16)+.16*noise(6),.25,1.2);bare=1-.65*np.exp(-(((abs(place[...,0])-.02)/.007)**2+((place[...,1]-.098)/.006)**2))
whiskers=dots(.8,.0001,(smooth(.05,.5,z['beard'])*clump*bare).clip(0,1))
specks=np.where(z['beard']>.05,.5-.5*whiskers-.1*pores,.5-.42*pores+.04*np.clip(noise(3),-2,2))
save('skin-detail',[*slopes(relief),specks],90)

half=SIDE//2;place=paint(half);z=zones(place)
y,x=np.mgrid[0:half,0:half];col,row=H.unchart((x+.5)/half,(y+.5)/half)
# What a man has at 38 and the photographed skins of 20 and 30 have not: creases
# of the forehead, crow's feet, folds by the mouth, freckles from years of sun.
# Drawn on the first head, whose eyes give the places. Sizes are estimates from
# the crew's portraits of 1969 (scripts/inputs/heads/likeness.json).
eye=shape.eyes[0][0];px_,py_,pz_=place[...,0],place[...,1],place[...,2];ahead=smooth(-.01,.02,pz_);ax_=abs(px_)
wide=lambda s:(lambda g:g/g.std())(gaussian_filter(rng.standard_normal((half,half)),s))
def crease(points,breadth,seed):
    """A fold along a line through points of x and height, both cheeks, 0 to 1."""
    pts=np.array(points);t=np.linspace(0,1,60);k=np.linspace(0,1,len(pts))
    xs=np.interp(t,k,pts[:,0]);ys=np.interp(t,k,pts[:,1])
    d,i=cKDTree(np.c_[xs,ys]).query(np.stack([px_,py_],-1).reshape(-1,2),distance_upper_bound=.012)
    t=np.append(t,0)[np.minimum(i,60)];taper=np.sin(np.pi*np.clip(t*.94+.03,0,1))**.6
    return (np.exp(-(d/breadth)**2)*taper).reshape(half,half)*ahead
def forehead(rows,amount):
    out=np.zeros((half,half))
    for j,h in enumerate(rows):
        for a,b in ((-.046,-.004),(-.012,.047)): # two halves that miss each other by a little
            xs=np.linspace(a,b,9)+rng.normal(0,.0006,9);ys=eye[1]+h+.0035*np.cos(xs*62+j)*np.cos(xs*18)+rng.normal(0,.0007,9)+rng.normal(0,.0008)
            out=np.maximum(out,rng.uniform(.55,1)*crease(np.c_[xs,ys],.00085,j))
    return amount*out
def feet(amount,count):
    out=np.zeros((half,half))
    for s in (-1,1):
        for a in np.linspace(-42,30,count)+rng.normal(0,4,count):
            r0=rng.uniform(.0165,.0195);r1=r0+rng.uniform(.009,.017);c=np.cos(np.radians(a));q=np.sin(np.radians(a));m=(r0+r1)/2
            out=np.maximum(out,rng.uniform(.5,1)*crease([(s*(eye[0]+r0*c),eye[1]-.001+r0*q),(s*(eye[0]+m*c),eye[1]-.0018+m*q),(s*(eye[0]+r1*c),eye[1]-.001+r1*q)],.0007,0))
        for drop,l in ((.0105,.8),(.0145,1.)): # under the eye
            t=np.linspace(-.013*l,.017,7);out=np.maximum(out,.55*crease(np.c_[s*(eye[0]+t),eye[1]-drop+.006*(t/.017)**2+rng.normal(0,.0003,7)],.0008,0))
        for bx in (.0055,.0085):out=np.maximum(out,.45*crease([(s*bx,eye[1]+.012),(s*bx*1.05,eye[1]+.019),(s*bx*1.3,eye[1]+.027)],.001,0))
    return amount*out
def smile(amount):
    return amount*np.maximum(*[crease([(s*.0195,.146),(s*.0265,.137),(s*.032,.126),(s*.0345,.114)],.0021,0) for s in (-1,1)])
def freckles(share):
    k=np.zeros((half,half));sun=(z['cheek']+.7*z['nose']+.8*z['brow']+.35).clip(0,1)*(1-z['scalp'])*(1-z['lips'])*ahead
    j,i=np.nonzero(rng.random((half,half))<share*sun*.0042)
    for b in range(-4,5):
        for a in range(-4,5):
            r=rng.uniform(.7,2.1,len(i)) if (a,b)==(-4,-4) else r
            np.maximum.at(k,(np.clip(j+b,0,half-1),np.clip(i+a,0,half-1)),np.exp(-(a*a+b*b)/r**2)*(.35+.65*((i*7919+j*104729)%97)/97))
    return k
AGED={ # per skin: creases of the forehead (m above the eyes) and their depth, crow's feet and their number, fold by the mouth, freckles, share of the old skin's grain
    'young':((.036,.043,.050,.058),1.,1.,7,.75,.5,.42),'second':((.041,.051),.45,.6,5,.55,.4,.5),'middle':((.039,.047,.056),.7,.7,5,.85,1.,.45),'old':None}
CREASE=.00016       # m, depth of the deepest crease
FOLD=.00045         # m, depth of the fold by the mouth
FLAT=2e-7           # variance of brightness below which a pixel is outside the head
def relative(name):
    """Colour of a photographed skin relative to its cheek, evened out."""
    photo=np.asarray(Image.open(H.source/('skin-'+name+'.webp')),float)/255
    photo=np.where(photo<=.04045,photo/12.92,((photo+.055)/1.055)**2.4)
    at=[np.clip(row-H.CROP[1]-.5,0,photo.shape[0]-1),np.clip(col-H.CROP[0]-.5,0,photo.shape[1]-1)]
    image=np.stack([map_coordinates(photo[...,j],at,order=3,mode='nearest') for j in range(3)],-1).clip(.002,1)
    # Outside the head the skins are one flat colour. The foot of the neck reads a
    # little of it, so put skin there, and calm the stretched stubble above it.
    grey=image.mean(-1);flat=gaussian_filter((gaussian_filter(grey**2,2)-gaussian_filter(grey,2)**2<FLAT).astype(float),2)>.4
    neck=np.median(image[(py_>.03)&(py_<.07)&~flat&(ax_<.06)],0);away=gaussian_filter(gaussian_filter(flat.astype(float),4).clip(0,.5)*2,3).clip(0,1)[...,None]
    image=image*(1-away)+neck*away
    foot=.8*smooth(.075,.045,py_)[...,None];image=image*(1-foot)+foot*(.5*neck+.5*np.stack([gaussian_filter(image[...,j],18) for j in range(3)],-1))
    weight=z['cheek']+.4*z['brow'];cheek=(image*weight[...,None]).sum((0,1))/weight.sum()
    ratio=image/cheek
    # The photographs hold some shade from the studio. Take half of the broad part out.
    broad=np.exp(gaussian_filter(np.log(ratio.mean(-1)),55))
    return ratio/(broad**.5)[...,None]
def photographed(who,ratio,keep):
    """The colour of a man from his own photographs (scripts/heads_photo.py), where they saw him, over the CC0 skin."""
    if not who:return ratio,None
    man=H.heads[who];d=np.load(H.source/man['photo']);sure=d['sure'].astype(float);log=d['log'].astype(float).clip(-2.2,.7);up=gaussian_filter(H.Scalp(H.Head(who),rng).cover(place.reshape(-1,3)).reshape(half,half),1.2)
    # The folds at the corners of a smiling mouth stay out.
    ends=np.exp(-(((ax_-MOUTH_END[0])/.008)**2+((py_-MOUTH_END[1])/.009)**2)**2)*ahead;sure=sure*(1-.85*ends)
    # Hair stands on the scalp as strands, so the skin under it is an even, darker tone of the
    # same colour. The photographs' own light and dark show through it a little.
    grown=up;lock=np.array(man['hair']['colour'])*(1-man['hair']['grey'])+np.array(GREY)*man['hair']['grey'];under=np.log(lock*UNDER/np.array(man['tone']))
    seen=log.mean(-1);wave=np.where(grown>.5,seen-gaussian_filter(seen*grown,20)/np.maximum(gaussian_filter(grown,20),.05),0).clip(-.3,.3)*sure
    sure=sure*(1-np.clip(1.5*d['hair'],0,1)*(1-grown)) # hair in the picture where none stands here would be a stain
    # Where no photograph looks, behind the ears, the CC0 skin's redness is not his.
    plain=np.log(ratio.clip(.03,3));plain=plain.mean(-1,keepdims=True)+.45*(plain-plain.mean(-1,keepdims=True))
    made_=plain*(1-sure[...,None])+log*sure[...,None]
    made_=made_*(1-grown[...,None])+(under+(.5*wave+.05*noise(1.)[:half,:half])[...,None])*grown[...,None]
    # Evening out the light evens out the beard's shadow too, so it goes back in, as deep as the portraits have it.
    made_=made_+gaussian_filter(z['beard'],5)[...,None]*man['beard']*np.array(SHADOW)
    return np.exp(made_),grown
SHADOW=(-.19,-.18,-.12) # log of what a full beard's shadow takes from red, green and blue (estimate)
UNDER=.85           # brightness of the scalp between strands, of the hair's own (estimate)
MOUTH_END=(.031,.1105)  # m, a corner of the mouth
GREY=(.34,.31,.275) # grey hair, as skin.wgsl has it
SHARED_HUE=.45     # share kept of how the shared skins' hue wanders: at full strength eye sockets are yellow as bruises
GRAIN=14.           # pixels: what is finer than this in the old skin is grain, not shape
low=lambda a,s:np.stack([gaussian_filter(a[...,j],s) for j in range(3)],-1)
elder=np.log(relative('old').clip(.05,3));elder-=low(elder,GRAIN);elder=elder.clip(-.4,.3)
colour=np.zeros((SIDE,SIDE,3));lines=np.zeros((SIDE,SIDE,3))
DEPTH=.0011         # m of height for a fold e times darker than the skin around it (estimate)
MOTTLED=3.          # a mark is a fold when it is this many times darker than the cheek's own mottling
FLATTEST=.000005    # m, less relief than this does not show
FOLDED=.05          # share of a cheek that may be in folds; its pores are drawn apart
def folds(tone):
    """Height of the folds in a photograph. Blood, freckles and the film's grain are light and dark too, and are not relief."""
    mark=gaussian_filter(tone,.8)-gaussian_filter(tone,5.)
    cheek=mark[z['cheek']>.5];usual=np.median(abs(cheek-np.median(cheek)))*1.48 # as a standard deviation
    return DEPTH*np.clip(mark+MOTTLED*usual,-.35,0)
def check_smooth(name,h):
    share=(abs(h[z['cheek']>.5])>FLATTEST).mean()
    if share>FOLDED:raise SystemExit(f'{name}: a cheek like orange peel, {share:.0%} of it raised or sunk by marks in its photograph')
def shared(a,k):
    """A skin at half size, for a quarter of the last quarter."""
    place_=(y+.5)/half*2,(x+.5)/half*2;inside=((place_[0]>=k//2)&(place_[0]<k//2+1)&(place_[1]>=k%2)&(place_[1]<k%2+1))
    at=[(place_[0]%1)*half-.5,(place_[1]%1)*half-.5];soft=low(a,1.)
    return inside,np.stack([map_coordinates(soft[...,j],at,order=1,mode='nearest') for j in range(3)],-1)
for k,(name,who) in enumerate([(H.heads[w]['skin'],w) for w in H.OWN]+[(n,None) for n in H.SKINS]):
    ratio=relative(name);keep=(1-z['scalp']);made=np.zeros((half,half));ratio,own=photographed(who,ratio,keep)
    if own is None:grey_=ratio.mean(-1,keepdims=True);ratio=grey_*(ratio/grey_.clip(.01))**SHARED_HUE
    if AGED[name] and own is None:
        rows,brow_,foot_,many,fold_,spots,grain_=AGED[name]
        # The old skin's own eyes and lips stay out: they sit a little elsewhere.
        calm=keep*(1-z['lips'])*smooth(.013,.02,np.hypot(ax_-eye[0],(py_-eye[1])*1.25))
        ratio=ratio*np.exp(grain_*elder*calm[...,None])
        cut=np.maximum(forehead(rows,brow_),feet(foot_,many));deep=smile(fold_)
        blotch=np.clip(.6*wide(9)+.5*wide(22),-2,2)[...,None]*np.array([-.012,-.03,-.034])
        ratio*=np.exp(blotch*(1-z['lips'])[...,None])
        ratio*=np.exp(-(cut*.2+deep*.13)[...,None]*np.array([.75,1.,1.05]))
        ratio*=np.exp(-.34*spots*freckles(1.)[...,None]*np.array([.6,1.,1.25]))
        made=-CREASE*cut-FOLD*deep
    # Hair has its own geometry. Leave bare scalp under it.
    if own is None:ratio=ratio*keep[...,None]+(1-keep)[...,None]*np.array([.93,.9,.88])*(1+.05*noise(3)[:half,:half,None]*.5)
    tone=np.log(ratio.mean(-1).clip(.05,3))
    relief_=folds(tone)*keep*(1-.6*z['lips']);check_smooth(who or name,relief_)
    h=relief_+made
    soft=gaussian_filter(z['beard']*(clump*bare)[::2,::2][:half,:half].clip(0,1),3);gx,gy=slopes(h);own_=min(k,3);r=slice((own_//2)*half,(own_//2+1)*half),slice((own_%2)*half,(own_%2+1)*half)
    if own is not None:soft=own # for a photographed man blue says where hair stands
    tint,relief_=np.sqrt(np.clip(ratio/HEADROOM,0,1)),np.stack([gx,gy,soft],-1)
    if who:colour[r],lines[r]=tint,relief_
    else:
        r=slice(half,2*half),slice(half,2*half)
        for whole,part in ((colour,tint),(lines,relief_)):
            inside,small=shared(part,k-len(H.OWN));whole[r][inside]=small[inside]
save('skin-colour',[colour[...,i] for i in range(3)],88);save('skin-lines',[lines[...,i] for i in range(3)],88)
