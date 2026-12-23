# uv run --with numpy --with scipy --with pillow --with trimesh --with embreex python scripts/heads.py [--maps] [head ...]
# Builds the crew's and the closeout team's heads from models/heads.json: skin,
# eyes, lashes, brows and hair, a near and a far mesh of each, in the vertex
# format of scripts/models.mjs, and with --maps the skin layers of detailMap.
# Also writes src/gpu/heads.wgsl, the few numbers per head the shader needs.
# The parts come from scripts/inputs/heads (CC0, see scripts/heads_source.py).
#
# In these meshes the vertex colour is data, not colour:
#   red    how far a blink turns the point about the eye, 128 for not at all;
#          in hair 255 marks the scalp under the strands
#   green  how much of the sky the point sees past the rest of the head;
#          in skin 255 marks the lining behind the lids
#   blue   the head's place in the table
# and the finish code says what the point is (skin, eye, fine hair, hair).
import argparse,gzip,json,math,pathlib,struct
import numpy as np
from PIL import Image
from scipy.interpolate import LinearNDInterpolator,NearestNDInterpolator
from scipy.ndimage import gaussian_filter,map_coordinates
from scipy.sparse import coo_matrix,diags,identity
from scipy.sparse.linalg import splu,spsolve
from scipy.spatial import cKDTree
import trimesh
SKIN,EYE,FINE,HAIR=140,141,142,143 # finish codes, HEAD's range is 140 to 149
root=pathlib.Path(__file__).resolve().parent.parent
source=root/'scripts/inputs/heads'
models=root/'public/assets/models'
heads={k:v for k,v in json.loads((root/'models/heads.json').read_text()).items() if k!='note'}
order=list(heads)
# Where the old head had its eyes, metres above and ahead of the base of the
# neck. Every cap, headset, helmet and sight line in the game is set to it.
EYE_Y,EYE_Z=.177,.0765
DECIMETRE=.1
LID_RANGE=1.1       # radians of blink that full red stands for
YOUNG,OLD=25,90     # years at the two ends of MakeHuman's age targets
ATLAS=(1310,370,2044,1745) # the head's island in the 2,048 pixel skins
CROP=(1300,360)     # corner of the crop kept in scripts/inputs/heads
FACE=(850,1280)     # the face's rows of the island, given more of the map
FACE_GAIN=2.4       # how much more
MARGIN=.012         # of the map left clear at each edge

base=np.load(source/'makehuman-head.npz')
def target(name):
    move=np.zeros((len(base['points']),3))
    move[base['t:'+name+':i']]=base['t:'+name+':d']/8192
    return move
def has(name):return 't:'+name+':i' in base.files
def morph(p):
    v=base['points'].astype(float).copy()
    a=p['age'];w=p['weight'];m=p['muscle']
    for age,share in (('young',1-a),('old',a)):
        v+=share*target('caucasian-male-'+age)
        for muscle,part in (('average',1-m),('max',m)):
            for weight,much in (('min',max(0,-w)),('average',1-abs(w)),('max',max(0,w))):
                # The young man of average build is the base mesh itself, so he has no target.
                if share*part*much>0 and has('universal-male-%s-%smuscle-%sweight'%(age,muscle,weight)):v+=share*part*much*target('universal-male-%s-%smuscle-%sweight'%(age,muscle,weight))
    for name,amount in p['shape'].items():
        sides=[name] if has(name) else ['l-'+name,'r-'+name]
        for side in sides:v+=amount*target(side)
    return v
FRAME_FROM=((-.10,.012,.045),(-.055,.026,.058),(-.02,.041,.066)) # m: height by the eyes, then where the frame begins and has full say
FRAME_TOP=.06       # m above the eyes, where the crown begins to be raised
FRAME_BACK=(.03,-.05) # m, ahead of the head's middle and behind it: where the depth of the skull changes
def frame(q,f):
    """Broadens the skull and jaw about the features, by height: the outline of a photographed man.
    q is measured from between the eyes, m. MakeHuman's targets cannot do it without the features."""
    x,y,z=np.atleast_2d(q).T;high,start,full=np.array(FRAME_FROM).T
    part=smooth(np.interp(y,high,start),np.interp(y,high,full),abs(x))
    level,gain=np.array(f['wide']).T;gain=np.interp(y,level/1000,gather(gain))
    back=smooth(FRAME_BACK[0]-EYE_Z,FRAME_BACK[1]-EYE_Z,z)
    middle=f['eyes']+(1-f['eyes'])*smooth(-.13,-.19,y) # the neck keeps its own size
    fade=smooth(-.19,-.13,y)
    x=x*(middle+(1+(gain-1)*fade-middle)*part)
    y=np.where(y>FRAME_TOP,FRAME_TOP+(y-FRAME_TOP)*f['high'],y)
    z=z+back*(f['deep']-1)*fade*(z-(FRAME_BACK[0]-EYE_Z))
    return np.c_[x,y,z]
def gather(g):return np.convolve(np.pad(g,1,mode='edge'),[.2,.6,.2],'valid') # no steps from one height to the next
def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def fitted(p):
    """The small smooth offset that scripts/heads_fit.py found left over after the targets, in decimetres.
    It hangs on points about the plain young man's eyes, so the same field serves any mesh of him."""
    fit=json.loads((source/p['fit']).read_text())
    plain=morph({'age':p['age'],'weight':p['weight'],'muscle':p['muscle'],'shape':{}})*DECIMETRE
    near=np.exp(-((plain[:,None]-np.array(fit['centres'])[None])**2).sum(2)/(2*fit['reach']**2))
    move=near/np.maximum(1,near.sum(1,keepdims=True))@np.array(fit['offset'])
    if 'points' in fit: # what the photographs' own shading asked for on top (scripts/heads_pixels.py), and his smile
        far=np.array(fit['moved'])+p.get('smile',0)*np.array(fit['smile'])
        move[fit['points']]+=far
    return move/DECIMETRE
def sphere(points):
    a=np.c_[2*points,np.ones(len(points))]
    c=np.linalg.lstsq(a,(points**2).sum(1),rcond=None)[0]
    return c[:3],math.sqrt(c[3]+(c[:3]**2).sum())
def subdivide(p,f,c,fc):
    """One Catmull-Clark step on quads p[f], with map coordinates c[fc] kept linear."""
    def split(faces,count):
        e=np.sort(np.stack([faces,np.roll(faces,-1,1)],-1).reshape(-1,2),1)
        key,inverse=np.unique(e[:,0].astype(np.int64)*count+e[:,1],return_inverse=True)
        return np.c_[key//count,key%count],inverse.reshape(-1,4)
    n=len(p);edges,fe=split(f,n);centre=p[f].mean(1)
    uses=np.bincount(fe.ravel(),minlength=len(edges))
    middle=p[edges].mean(1);sums=np.zeros_like(middle)
    np.add.at(sums,fe.ravel(),np.repeat(centre,4,0))
    inside=uses==2
    edge=np.where(inside[:,None],(2*middle+sums)/4,middle)
    valence=np.bincount(f.ravel(),minlength=n).astype(float)
    q=np.zeros_like(p);r=np.zeros_like(p);ends=np.zeros(n)
    np.add.at(q,f.ravel(),np.repeat(centre,4,0))
    for k in (0,1):np.add.at(r,edges[:,k],middle);np.add.at(ends,edges[:,k],1)
    v=np.maximum(valence,1)[:,None]
    corner=(q/v+2*r/np.maximum(ends,1)[:,None]+(v-3)*p)/v
    rim=np.zeros(n,bool);rim[edges[~inside].ravel()]=True
    side=np.zeros_like(p);many=np.zeros(n)
    for k in (0,1):np.add.at(side,edges[~inside,k],p[edges[~inside,1-k]]);np.add.at(many,edges[~inside,k],1)
    soft=rim&(many==2);corner[rim]=p[rim];corner[soft]=.75*p[soft]+.125*side[soft]
    corner[valence==0]=p[valence==0]
    def quads(faces,fedge,count,edgecount):
        i=np.arange(len(faces))+count+edgecount;e=fedge+count
        return np.concatenate([np.stack([faces[:,k],e[:,k],i,e[:,k-1]],1) for k in range(4)])
    cedges,ce=split(fc,len(c))
    return (np.concatenate([corner,edge,centre]),quads(f,fe,n,len(edges)),
        np.concatenate([c,c[cedges].mean(1),c[fc].mean(1)]),quads(fc,ce,len(c),len(cedges)))
def unit(v):return v/np.maximum(1e-12,np.linalg.norm(v,axis=-1,keepdims=True))
def normals(p,f):
    n=np.cross(p[f[:,2]]-p[f[:,0]],p[f[:,3]]-p[f[:,1]]);out=np.zeros_like(p)
    for k in range(4):np.add.at(out,f[:,k],n)
    return unit(out)
def triangles(f):return np.concatenate([f[:,[0,1,2]],f[:,[0,2,3]]])

# The island is unwrapped evenly. The map spends more of its rows on the face.
def spread():
    t=np.linspace(0,1,2049);row=ATLAS[1]+t*(ATLAS[3]-ATLAS[1])
    soft=60. # rows over which the density changes
    gain=1+(FACE_GAIN-1)/(1+np.exp((FACE[0]-row)/soft*3))/(1+np.exp((row-FACE[1])/soft*3))
    total=np.concatenate([[0],np.cumsum((gain[1:]+gain[:-1])/2)])
    return t,total/total[-1]
grid,warped=spread()
def chart(c):
    """Map coordinates 0 to 1 of points of the original skins."""
    s=(c[:,0]*2048-ATLAS[0])/(ATLAS[2]-ATLAS[0]);t=((1-c[:,1])*2048-ATLAS[1])/(ATLAS[3]-ATLAS[1])
    return np.clip(np.c_[s,np.interp(t,grid,warped)],0,1)*(1-2*MARGIN)+MARGIN
def unchart(u,v):
    s=(u-MARGIN)/(1-2*MARGIN);t=np.interp((v-MARGIN)/(1-2*MARGIN),warped,grid)
    return ATLAS[0]+s*(ATLAS[2]-ATLAS[0]),ATLAS[1]+t*(ATLAS[3]-ATLAS[1])

COLLAR=.05          # m, from here down the neck passes any collar
NAPE=.12            # m, where it begins to be drawn in to do so
NECK=(.058,.056)    # m, half width and half depth it is drawn in to
# How much wider than that it may be, by height, m: the shoulders begin inside a collar. At its widest it
# still turns inside a helmet ring of 142 mm (tests/necks.test.ts). MakeHuman's own men are wider yet.
SHOULDER=.23        # m, how far out his own shoulders are kept, before they are drawn in to the base of the neck
NECK_OPENS=((-.055,1.62),(-.02,1.5),(0,1.36),(.02,1.19),(.04,1.07),(.06,1.01),(.075,1.))
# The crew's necks are seen bare, above the open ring of a suit. There a neck goes down nearly as wide
# as it is under the jaw, and the shoulders begin below the ring (AS11-37-5528).
CREW=('commander','pilot','lander')
CREW_OPENS=((-.055,1.08),(-.02,1.06),(0,1.04),(.03,1.02),(.06,1.01),(.075,1.))
# From below the ear round to the nape the trapezius carries it out to the shoulder (S69-31741 to 31743).
# How much wider there, by height, m, and where it is, degrees round the neck from straight ahead. Estimates.
TRAPEZIUS=((-.055,.34),(-.02,.31),(0,.27),(.02,.2),(.04,.125),(.06,.055),(.08,.015),(.095,0))
TRAPEZIUS_AT=(55,125)
NAPE_GROOVE=.35     # share of it missing straight behind, between the two muscles
# The larynx and the hollow above the breastbone: height, half height, half width and how far out, m. Estimates.
THROAT=((.013,.009,.011,.0045),(-.022,.012,.012,-.005))
CREW_TURNS=.4       # share of the way in that the skin of their shoulders goes down, or the neck would end at the ring
# The muscle from behind the ear to the inner end of the collarbone, sternomastoid: degrees round the neck
# from straight ahead, by height, m. How far it stands out and the hollow ahead of it are estimates.
CORD=((-.05,17),(-.02,24),(.02,43),(.05,64),(.08,88),(.1,104))
CORD_STANDS,CORD_WIDE,CORD_HOLLOW=.0115,.0135,.002 # m
NECK_AXIS=-.012     # m, ahead of the head frame's origin, where every collar is centred
FOOT=-.055          # m, the neck ends out of sight here
LID_FALLS=.0005     # m a point comes down in a blink to count as upper lid
MOST=(100,85)       # percentile, along the lids of the far and the near mesh, of the travel they need to meet
LID_UNDER=.0003     # m off the ball at which the skin behind the edge of a shut lid lies
LID_EDGE=.0006      # m from the open edge that counts as the edge
LID_CLEARS=.0010    # m off the ball the front of a shut lid stands at least
LID_LETS=.006       # m above the fold in which the skin gives way as the lid comes down
LID_SMOOTHS=.8      # share of the fold that goes; the rest stays as a soft crease (estimate)
LID_LAPS=.0007      # m the upper lid comes down past the edge of the lower
TRAVEL=(.5,2.)     # least and most of MakeHuman's own blink a man's lids may take
EYE_OUT=0.          # m, the pupil sits in the middle of the lids
CROWN_FROM=(.232,.288) # m, from the top of the forehead to the crown
SHEET=.017      # m from the edge of the lids at which the skin no longer follows them: below the brow
EYE_BALL=.0120      # m, radius of a grown man's eye
LID_REST=.00035     # m the skin of a lid stands off the ball
LID_GAP=.00015      # m between the white of the eye and the lid
SKIN_SCALE=1.7      # of the original unwrapping, per m down the neck (estimate)
# The original skin has a pale line drawn along the lower edge of the face's island, and behind the ear the mesh
# reaches across it. On a bare neck it showed as a dotted seam. So the map of one is folded back before that line.
# Coordinates across the original skins, measured on the edge of the island:
DOWN_FROM,DOWN_AT,DOWN_SLOPE=.08,.9495,2. # a height, m, its place there, and how much per m further down
DOWN_TO=.105        # m, the height from which down it is folded
DOWN_FADES=.03      # m over which a man's own edge gives way to that plain cylinder
DOWN_FOLD=((0,.985),(41,.96),(60,.945),(80,.932),(115,.932),(125,.944),(140,.94),(160,.925),(180,.914)) # by degrees round the neck, clear of the line
DOWN_STRIP,DOWN_HAIR=.03,.909 # how wide a strip of skin is mirrored to and fro there, and where the painted hair ends
REFLECT=.02         # m of real neck skin mirrored to and fro below the seam of the unwrapping
class Head:
    def __init__(self,name):
        self.name=name;self.p=p=heads[name];self.id=order.index(name)
        v=morph(p)+(fitted(p) if 'fit' in p else 0);lid=target('eye-left-closure')+target('eye-right-closure')
        v-=p.get('open',0)*lid # how far the lids stand open past the shape's own
        shut=v+lid*(1+p.get('open',0))
        eyes=[sphere(v[base[k]])[0] for k in ('left','right')]
        middle=(eyes[0]+eyes[1])/2;k=DECIMETRE*p['size']
        place=lambda q:(frame((q-middle)*k,p['frame']) if 'frame' in p else (q-middle)*k).reshape(q.shape)+[0,EYE_Y,EYE_Z]
        v=place(v);shut=place(shut)
        for q in (v,shut):q[:,1]+=p.get('crown',0)*smooth(*CROWN_FROM,q[:,1]) # the hair hid his crown from the fit; the outlines give its height
        crew=name in CREW
        flat=base['faces'].astype(int);corner=base['corners'].astype(int);coords=base['coords'].astype(float)
        on=(coords[corner][:,:,0]*2048>ATLAS[0]-6).all(1)
        low=~on&(v[flat][:,:,1].min(1)>FOOT-.02)&(v[flat][:,:,1].max(1)<.12)&(np.hypot(v[flat][:,:,0],v[flat][:,:,2]).max(1)<SHOULDER)&(coords[corner][:,:,1]>.6).all(1)
        # Below the seam the skin of the neck repeats, mirrored, so that it meets itself.
        # The unwrapping is cut down the back, so each side reads its own edge of it.
        seam=np.intersect1d(flat[on],flat[low]);bearing=lambda q:np.arctan2(abs(q[...,0]),q[...,2]-NECK_AXIS)
        upper=flat[on];uc=corner[on];us=np.sign(v[upper][:,:,0].mean(1));lf=flat[low];ls=np.sign(v[lf][:,:,0].mean(1))
        slimmed=self.gathered(v,crew)
        extra=[];lc=np.zeros_like(lf);made=len(coords)
        for side in (-1,1):
            at=np.isin(upper,seam)&(us==side)[:,None];vs,first=np.unique(upper[at],return_index=True);cs=coords[uc[at][first]]
            o=np.argsort(bearing(v[vs]));b=bearing(v[vs])[o];mine=np.unique(lf[ls==side]);q=v[mine];qb=bearing(q)
            drop=np.maximum(0,np.interp(qb,b,v[vs][o][:,1])-q[:,1])
            inwards=1 if cs[:,1].mean()<.5 else -1 # away from this side's edge of the unwrapping
            new=np.c_[np.interp(qb,b,cs[o][:,0]),np.interp(qb,b,cs[o][:,1])+inwards*SKIN_SCALE*REFLECT*(1-np.cos(drop/REFLECT*math.pi/2))/2*1.27]
            if crew:
                def fold(u,b):
                    most=np.interp(np.degrees(b),*np.array(DOWN_FOLD).T);wide=np.minimum(DOWN_STRIP,most-DOWN_HAIR)
                    return np.where(u>most,most-wide+abs((u-most)%(2*wide)-wide),u)
                w=slimmed[mine];new=np.c_[fold(self.downwards(b,(slimmed[vs][o][:,1],cs[o][:,0]),w[:,1],qb),qb),np.interp(qb,b,cs[o][:,1])]
                on_neck=(slimmed[upper][:,:,1]<DOWN_TO)&(us==side)[:,None];mind=np.unique(uc[on_neck],return_index=True)
                coords[mind[0],0]=fold(coords[mind[0],0],bearing(v[upper[on_neck][mind[1]]]));cs=np.c_[fold(cs[:,0],bearing(v[vs])),cs[:,1]]
            known=dict(zip(vs,cs));new=np.array([known.get(i,e) for i,e in zip(mine,new)])
            place_of=np.zeros(len(v),int);place_of[mine]=np.arange(len(mine))+made;made+=len(mine)
            lc[ls==side]=place_of[lf[ls==side]];extra.append(new)
        extra=np.concatenate(extra)
        faces=np.concatenate([flat[on],lf]);corners=np.concatenate([corner[on],lc])
        v,shut=self.gathered(v,crew),self.gathered(shut,crew)
        self.cage=np.c_[v,shut],faces,np.concatenate([coords,extra]),corners
        self.levels=[self.cage]
        for _ in range(3):self.levels.append(subdivide(*self.levels[-1]))
        balls=[place(c) for c in eyes]
        if 'ball' in p: # the photographs' irises say where his eyes are; every man's eye is one size, and the lids lie on it
            fitted_at=np.array(json.loads((source/p['fit']).read_text())['middle']);off=middle*k-fitted_at
            balls=[np.array([side*p['ball'][0]-off[0],EYE_Y+p['ball'][1]-off[1],EYE_Z]) for side in (1,-1)]
            # one depth for both: an edge tucked far under its fold would seat its ball too deep, never too far forward
            depth=max(self.seat(c)[0] for c in balls);balls=[self.settle(np.array([c[0],c[1],depth])) for c in balls]
        for c in balls:self.close(c)
        # The ball fills the lids: its radius is the distance to the nearest lid.
        skin=self.levels[3][0][np.unique(self.levels[3][1]),:3];self.eyes=[];self.rims=[]
        f3=self.levels[1][1];e=np.sort(np.stack([f3,np.roll(f3,-1,1)],-1).reshape(-1,2),1);key,many=np.unique(e,axis=0,return_counts=True)
        rims=np.unique(key[many==1]);rim=self.levels[1][0][rims,:3] # the edges of the lids, where the skin is open
        for c in balls:
            near=self.loop(key[many==1],(np.linalg.norm(self.levels[1][0][:,:3]-c,axis=1)<.026)&(self.levels[1][0][:,2]>.03))
            if len(near) and 'ball' not in p:c[0]=(near[:,0].min()+near[:,0].max())/2+np.sign(c[0])*EYE_OUT
            if len(near):self.rims.append(near)
            c=c-[0,p.get('drop',0),0];self.eyes.append((c,min(EYE_BALL if 'ball' in p else 1,np.linalg.norm(skin-c,axis=1).min()-LID_GAP)))
        self.unroll()
    def gathered(self,q,crew):
        """The points of a head with its neck drawn in to pass a collar."""
        q=q.copy()
        fall=np.clip((NAPE-q[:,1])/(NAPE-COLLAR),0,1);fall=fall*fall*(3-2*fall)
        fall*=1-np.clip((q[:,1]-.03)/.022,0,1)*np.clip((q[:,2]-.012)/.03,0,1) # not the jaw
        round_=np.degrees(np.arctan2(abs(q[:,0]),q[:,2]-NECK_AXIS));opens=np.interp(q[:,1],*np.array(CREW_OPENS if crew else NECK_OPENS).T)
        if crew:opens=opens+np.interp(q[:,1],*np.array(TRAPEZIUS).T)*smooth(*TRAPEZIUS_AT,round_)*(1-NAPE_GROOVE*smooth(150,180,round_))
        far=np.hypot(q[:,0]/NECK[0],(q[:,2]-NECK_AXIS)/NECK[1])/opens
        slim=1/np.maximum(far,1e-6)*np.minimum(far,1+.04*np.tanh(np.maximum(far-1,0)/.04))
        slim=1+(slim-1)*fall;slim[q[:,1]>NAPE]=1
        if crew:q[:,1]-=CREW_TURNS*fall*np.maximum(0,1-slim)*np.hypot(q[:,0],q[:,2]-NECK_AXIS)
        q[:,0]*=slim;q[:,2]=NECK_AXIS+(q[:,2]-NECK_AXIS)*slim
        if crew:
            x,z=q[:,0],q[:,2]-NECK_AXIS;far=np.maximum(np.hypot(x,z),1e-6)
            aside=(np.degrees(np.arctan2(abs(x),z))-np.interp(q[:,1],*np.array(CORD).T))*math.pi/180*far
            lift=CORD_STANDS*np.exp(-(aside/CORD_WIDE)**2)-CORD_HOLLOW*np.exp(-((aside+2*CORD_WIDE)/CORD_WIDE)**2)
            lift*=1-.6*smooth(75,100,round_) # it goes in under the edge of the trapezius
            grow=1+lift*fall*np.clip((.1-q[:,1])/.04,0,1)/far
            for high,tall,wide,out in THROAT:grow+=out*np.exp(-((q[:,1]-high)/tall)**2-(x/wide)**2)*(z>0)*fall/far
            q[:,0]*=grow;q[:,2]=NECK_AXIS+z*grow
        return q
    def downwards(self,b,edge,y,bearing):
        """Where the skin of a bare neck lies across the map, below the face's island. The unwrapping of a neck is a
        plain cylinder, but its lower edge is not level. b, edge: bearing, height and place of that edge."""
        level=lambda h:DOWN_AT+DOWN_SLOPE*(DOWN_FROM-h);high,at=edge
        return level(y)+np.interp(bearing,b,at-level(high))*np.exp(-np.maximum(0,np.interp(bearing,b,high)-y)/DOWN_FADES)
    def loop(self,edges,mine):
        """The edge of the lids of one eye, point after point round the opening, against the clock as seen from in front."""
        edges=edges[mine[edges].all(1)];beside={}
        for a,b in edges.tolist():beside.setdefault(a,[]).append(b);beside.setdefault(b,[]).append(a)
        best=[]
        while beside:
            at=next(iter(beside));way=[]
            while at is not None:way.append(at);at=next((b for b in beside.pop(at) if b in beside),None)
            best=max(best,way,key=len)
        q=self.levels[1][0][best,:3];x,y=q[:,0],q[:,1]
        return q if (x*np.roll(y,-1)-y*np.roll(x,-1)).sum()>0 else q[::-1]
    def seat(self,c):
        """Depth at which a ball of a man's size fills the lids of one eye, with their edges, and how far each must move to rest on it."""
        q,f=self.levels[1][:2];e=np.sort(np.stack([f,np.roll(f,-1,1)],-1).reshape(-1,2),1);key,many=np.unique(e,axis=0,return_counts=True)
        rim=np.unique(key[many==1]);rim=rim[(np.hypot(*(q[rim,:2]-c[:2]).T)<.024)&(q[rim,2]>.03)];edge=q[rim,:3];reach=EYE_BALL+LID_REST
        aside=np.hypot(edge[:,0]-c[0],edge[:,1]-c[1]);over=aside<.85*reach;front=lambda a:np.sqrt(np.maximum(reach**2-np.minimum(a,.95*reach)**2,0))
        return np.median(edge[over,2]-front(aside[over])),edge,lambda z:(z+front(aside)-edge[:,2])*smooth(1.,.78,aside/reach)
    def settle(self,c):
        """Brings the lids onto the ball at c along the line of sight, so that their opening stays as the photographs have it from the front.
        Only the edges are told where to go. The skin from there to the brow follows as a thin sheet would, so that the
        crease the photographs gave him is still one crease, and no other appears."""
        _,edge,rest=self.seat(c);need=rest(c[2]);reach=EYE_BALL+LID_REST
        for l in self.levels:
            p,f=l[:2];part=np.nonzero((np.linalg.norm(p[:,:3]-c,axis=1)<SHEET+.02)&(p[:,2]>.03))[0];where=-np.ones(len(p),int);where[part]=np.arange(len(part));n=len(part)
            e=np.concatenate([f[:,[k,(k+1)%4]] for k in range(4)]);e=where[e];e=e[(e>=0).all(1)];e=np.unique(np.sort(e,1),axis=0)
            long=np.maximum(np.linalg.norm(p[part[e[:,0]],:3]-p[part[e[:,1]],:3],axis=1),1e-5);w=long.mean()/long
            A=coo_matrix((np.r_[w,w],(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),(n,n)).tocsr();D=np.maximum(np.asarray(A.sum(1)).ravel(),1e-9);L=diags(1/D)@A-identity(n)
            q=p[part,:3];d=np.linalg.norm(q[:,None]-edge[None],axis=2);near=d.argmin(1);d=d.min(1);h=long.mean();hold=np.zeros(n);goal=np.zeros(n)
            count=np.unique(np.sort(np.concatenate([f[:,[k,(k+1)%4]] for k in range(4)]),1),axis=0,return_counts=True);open_=np.unique(count[0][count[1]==1]);rim=where[open_];rim=rim[rim>=0];rim=rim[d[rim]<.004]
            hold[rim]=1;goal[rim]=need[near[rim]];still=d>SHEET;hold[still]=1
            stiff=(L.T@L);push=np.zeros(n);why=np.zeros(n)
            a=np.hypot(q[:,0]-c[0],q[:,1]-c[1]);skin_=c[2]+np.sqrt(np.maximum(reach**2-np.minimum(a,.93*reach)**2,0))
            for _ in range(6): # what would still lie inside the ball is held on its face
                move=spsolve((stiff+diags(1e4*hold+push)).tocsc(),1e4*hold*goal+push*why)
                inside=(q[:,2]+move<skin_-1e-5)&(a<.93*reach)&(q[:,2]>c[2])&(hold==0)
                if not inside.any():break
                push[inside]=1.;why[inside]=(skin_-q[:,2])[inside]
            p[part,2]+=move;p[part,5]+=move
        return c
    def close(self,c):
        """Lets the lids of one eye travel as far as this man's take to meet: his are not the plain man's."""
        self.travel=max(self.meeting(c,*l[:2],most) for l,most in zip(self.levels[:2],MOST)) # the coarse edge has the farther to go
        for l in self.levels:
            mine=np.linalg.norm(l[0][:,:3]-c,axis=1)<.03;l[0][mine,3:]=l[0][mine,:3]+(l[0][mine,3:]-l[0][mine,:3])*self.travel
    def meeting(self,c,q,f,most):
        """Share of MakeHuman's own blink at which the lids of this mesh meet. A coarse edge is a chord, so it has farther to go."""
        e=np.sort(np.stack([f,np.roll(f,-1,1)],-1).reshape(-1,2),1);key,many=np.unique(e,axis=0,return_counts=True);key=key[many==1]
        near=lambda i:i[(np.linalg.norm(q[i,:3]-c,axis=1)<.026)&(q[i,2]>.03)];rim=near(np.unique(key));skin=near(np.unique(f))
        fall=q[skin,4]-q[skin,1];lid=skin[fall<-LID_FALLS] # what a blink brings down
        t=np.linspace(0,1,9)[:,None,None];along=lambda k:(q[k[:,0]]*(1-t)+q[k[:,1]]*t).reshape(-1,6)
        edge=along(key[np.isin(key,rim).all(1)]);front=along(np.unique(e[np.isin(e,lid).all(1)],axis=0)) # the edge itself stays; the skin before it comes down
        share=np.linspace(*TRAVEL,151);need=[]
        for x in c[0]+np.linspace(-.007,.007,8):
            low=edge[abs(edge[:,0]-x)<.0025,1].min();mine=front[abs(front[:,0]-x)<.0015]
            if not len(mine):continue
            foot=(mine[:,1]+share[:,None]*(mine[:,4]-mine[:,1])).min(1);need.append(share[np.argmax(foot<=low-LID_LAPS)] if (foot<=low-LID_LAPS).any() else TRAVEL[1])
        return float(np.percentile(need,most))
    def unroll(self):
        """The shut upper lid as one sheet. MakeHuman's blink brings the front of the lid down but leaves the fold it came
        out of standing proud, so that the lid would lie in the opening like a plate in a frame. Here the skin from
        above the fold to the lashes is let go and finds the smoothest way between them, clear of the ball."""
        p,f=self.levels[3][:2];turn=lids(self,p[:,:3],p[:,3:])
        ends=np.unique(np.sort(np.concatenate([f[:,[k,(k+1)%4]] for k in range(4)]),1),axis=0)
        self.open_=[np.unique(k[m==1]) for k,m in (np.unique(np.sort(np.concatenate([l[1][:,[k,(k+1)%4]] for k in range(4)]),1),axis=0,return_counts=True) for l in self.levels)]
        self.hems=[] # where the lashes of each upper lid stand
        for c,ball_ in self.eyes:
            part=np.nonzero((np.linalg.norm(p[:,:3]-c,axis=1)<.034)&(p[:,2]>.03))[0];n=len(part);where=-np.ones(len(p),int);where[part]=np.arange(n)
            e=where[ends];e=e[(e>=0).all(1)];both=np.concatenate([e,e[:,::-1]]);q=p[part,:3];down=-turn[part];shut=p[part,3:].copy()
            # Down from the still skin over the eye as long as each point comes farther down than the last: the front of the lid, to its hem.
            moving=down>LID_LEAST;edge_=p[self.open_[3],:3];edge_=edge_[(np.linalg.norm(edge_-c,axis=1)<.026)&(edge_[:,2]>.03)];a,b=edge_[edge_[:,0].argmin()],edge_[edge_[:,0].argmax()]
            upper=q[:,1]>np.interp(q[:,0],[a[0],b[0]],[a[1],b[1]])+LID_LAPS # above the line between the corners of the eye
            front=~moving&upper&(cKDTree(edge_).query(q)[0]>LID_EDGE)
            while True:
                go=both[front[both[:,0]]&~front[both[:,1]]];go=go[(down[go[:,1]]>down[go[:,0]]+1e-5)&moving[go[:,1]]]
                if not len(go):break
                front[go[:,1]]=True
            front&=moving;hem=np.zeros(n,bool);hem[both[front[both[:,0]]&moving[both[:,1]]&~front[both[:,1]],0]]=True;hem&=down>.5*down.max() # where the front turns under
            self.hems.append(part[hem])
            # The skin behind the hem goes in under it, close to the ball.
            behind=moving&~front;off=np.linalg.norm(shut-c,axis=1);most=down[moving].max();low=ball_+LID_UNDER
            tucked=low+(off-low)*smooth(.85,1.,down/most);shut[behind]=c+(shut-c)[behind]*(np.minimum(off,tucked)/off)[behind][:,None]
            # So does the edge itself, which stays where it is as the front comes down over it.
            edge=~moving&upper&(cKDTree(edge_).query(q)[0]<LID_EDGE);shut[edge]=self.tuck(q[edge],c,ball_)
            far=cKDTree(q[front]).query(q)[0];free=(front&~hem)|(~moving&~edge&(far<LID_LETS)&upper)
            w=np.ones(len(both));A=coo_matrix((w,both.T),(n,n)).tocsr();L=diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A-identity(n);stiff=L.T@L
            hold=np.where(free,0,1e3);push=np.zeros(n);why=np.zeros((n,2));sheet=shut.copy()
            for _ in range(8):
                solve=splu((stiff+diags(hold+push)).tocsc());sheet[:,1:]=np.stack([solve.solve(hold*shut[:,k+1]+push*why[:,k]) for k in (0,1)],1)
                reach=np.linalg.norm(sheet-c,axis=1);sunk=free&moving&(reach<ball_+LID_CLEARS-1e-5)
                if not sunk.any():break
                push[sunk]=1.;why[sunk]=(c+(sheet-c)*((ball_+LID_CLEARS)/reach)[:,None])[sunk][:,1:]
            shut[free]+=(sheet-shut)[free]*LID_SMOOTHS;p[part,3:]=shut
    def tuck(self,q,c,ball_):
        """Points of the edge of an upper lid with the lid shut: against the ball, under the front of the lid."""
        reach=np.linalg.norm(q-c,axis=1);say=smooth(.0,.0015,q[:,1]-c[1])*smooth(ball_*.92,ball_*.78,abs(q[:,0]-c[0]))
        return c+(q-c)*(1+(np.minimum(1,(ball_+LID_UNDER)/reach)-1)*say)[:,None]
    def surface(self,level):
        """Points of one level on the limit surface, with everything the packer needs."""
        p,f,c,fc=self.levels[level];fine,ff=self.levels[3][:2]
        full=fine[:len(p)];n=normals(fine[:,:3],ff)[:len(p)]
        return full[:,:3].copy(),full[:,3:],n,f,c,fc
def compact(p,f,*rest):
    used=np.unique(f);place=np.full(len(p),-1);place[used]=np.arange(len(used))
    return (p[used],place[f],*[r[used] for r in rest])

RAYS=160            # directions per point for the share of open sky
LIFT=.0006          # m a ray starts off the skin
def sky(p,n,solid):
    """Cosine-weighted share of the hemisphere that the head itself leaves open."""
    k=np.arange(RAYS)+.5;r=np.sqrt(k/RAYS);a=k*math.pi*(1+5**.5)
    local=np.c_[r*np.cos(a),r*np.sin(a),np.sqrt(1-r*r)]
    t=unit(np.cross(n,np.where(abs(n[:,:1])>.8,[[0,1,0]],[[1,0,0]])));b=np.cross(n,t)
    d=(local[None,:,:1]*t[:,None]+local[None,:,1:2]*b[:,None]+local[None,:,2:]*n[:,None]).reshape(-1,3)
    o=np.repeat(p+n*LIFT,RAYS,0)
    return 1-solid.ray.intersects_any(o,d).reshape(-1,RAYS).mean(1)
class Pack:
    """Collects parts in the vertex layout of scripts/models.mjs."""
    def __init__(self,id):self.id=id;self.rows=[];self.index=[];self.count=0;self.parts=0
    def add(self,p,n,f,code,uv=None,lid=0,ao=1,lift=0):
        m=len(p);row=np.zeros(m,np.dtype([('p','<f4',3),('n','i1',4),('c','u1',4),('uv','<u2',2)]))
        # Coarse steps pack well: 31 um in skin, 61 um and 4 degrees in hair, where neither shows.
        grid,turn=(2**15,1) if code in (SKIN,EYE) else (2**14,8)
        row['p']=np.round(p*grid)/grid
        row['n'][:,:3]=np.clip(np.round(unit(n)*127/turn)*turn,-127,127)
        row['n'][:,3]=np.round(127*np.broadcast_to(lift,m)/LIFT_RANGE)
        row['c'][:,0]=np.clip(np.round(128+127*np.broadcast_to(lid,m)/LID_RANGE),0,255)
        row['c'][:,1]=np.round(255*np.clip(np.broadcast_to(ao,m),0,1));row['c'][:,2]=self.id;row['c'][:,3]=code
        if uv is not None:row['uv']=np.round(np.clip(uv,0,1)*65535) if turn==1 else np.round(np.round(np.clip(uv,0,1)*1023)/1023*65535)
        self.rows.append(row);self.index.append(f+self.count);self.count+=m;self.parts+=1
    def write(self,name):
        rows=np.concatenate(self.rows);index=np.concatenate([i.reshape(-1) for i in self.index]).astype('<u4')
        body=b'SCL1'+struct.pack('<III',len(rows),len(index),0)+rows.tobytes()+index.tobytes()
        packed=gzip.compress(body,9,mtime=0);(models/(name+'.mesh')).write_bytes(packed)
        lo,hi=rows['p'].min(0),rows['p'].max(0)
        print(name,len(index)//3,'tris',len(packed)//1024,'KiB')
        return dict(parts=self.parts,verts=len(rows),tris=len(index)//3,bounds=[[round(float(x),4) for x in lo],[round(float(x),4) for x in hi]],bytes=len(packed))
LIFT_RANGE=.4       # change of a lid's distance from the level axis of the eye that a full byte stands for
def lifts(h,p,shut):
    """How much farther than open each point stands off its eye's level axis with the lids shut, as a share."""
    out=np.zeros(len(p))
    for c,r in h.eyes:
        mine=np.linalg.norm(p-c,axis=1)<.034;a=np.hypot(*(p-c)[:,1:].T);b=np.hypot(*(shut-c)[:,1:].T);out=np.where(mine,b/np.maximum(a,1e-6)-1,out)
    return np.clip(out,-LIFT_RANGE,LIFT_RANGE)
def lids(h,p,shut):
    """Signed turn of each point about its eye's level axis as the lids close, radians."""
    turn=np.zeros(len(p))
    for c,r in h.eyes:
        mine=(np.linalg.norm(p-c,axis=1)<.034)
        a=np.arctan2(p[:,1]-c[1],p[:,2]-c[2]);b=np.arctan2(shut[:,1]-c[1],shut[:,2]-c[2])
        turn=np.where(mine,b-a,turn)
    return turn
SHUT_LID=.9         # least share of the light a lid gets, of what it has when shut (estimate)
def lidded(h,p,n,turn,lift,tri):
    """Open sky and normals of the lids when shut. Open, most of the upper lid is folded away in the dark
    and faces back, and would close black: such points carry the way they face when shut, turned back."""
    out=np.zeros(len(p));q=p.copy();spin=lambda d,a:np.c_[d[:,0],d[:,1]*np.cos(a)+d[:,2]*np.sin(a),d[:,2]*np.cos(a)-d[:,1]*np.sin(a)] # as headSkinning in skin.wgsl
    for c,r in h.eyes:
        near=(abs(turn)>LID_LEAST)&(np.linalg.norm(p-c,axis=1)<.03);q[near]=c+spin(p[near]-c,turn[near])*np.c_[0*lift[near]+1,1+lift[near],1+lift[near]]
    shut=trimesh.Trimesh(q,tri,process=False);mine=abs(turn)>LID_LEAST;facing=np.array(shut.vertex_normals)
    # points doubled along the cuts of the unwrapping must share one normal
    _,same=np.unique((p[mine]*1e6).round().astype(int),axis=0,return_inverse=True);same=same.ravel();total=np.zeros((same.max()+1,3));np.add.at(total,same,facing[mine]);facing[mine]=unit(total)[same]
    facing[mine,2]=abs(facing[mine,2]) # the underside is only ever seen as a sliver where the lids meet, and there it is lid
    out[mine]=sky(q[mine],facing[mine],shut);back=spin(facing[mine],-turn[mine]);folded=smooth(*FOLDED,(back*n[mine]).sum(1))[:,None]
    # layers of the fold lie close when shut and hide each other from the rays, but it is one smooth lid that shows
    out[mine]=np.maximum(out[mine],folded[:,0]*LID_SKY*(.5+.5*facing[mine][:,2]))
    n=n.copy();n[mine]=unit(n[mine]*(1-folded)+back*folded)
    return out*smooth(LID_LEAST,LID_LEAST*10,abs(turn)),n
LID_SKY=.9         # share of the sky a shut lid sees when it faces ahead (estimate: the brow hides the rest)
FOLDED=(.8,.3)      # cosine between the way a point faces open and shut: from where to where it counts as folded away
LID_LEAST=.006      # radians: less than this does not turn, as in skin.wgsl
def mouth(p,ao):
    """Lips meet in a line, not a slot: light reaches a little way between them."""
    x,y,z=abs(p[:,0]),p[:,1],p[:,2]
    near=smooth(.034,.028,x)*smooth(.092,.097,y)*smooth(.127,.122,y)*smooth(.045,.06,z)
    return np.maximum(ao,.5*near)
OPEN_SKIN=253/255   # most sky that skin is packed with: full green marks the lining of the lids for skin.wgsl
def skin(h,pack,level,solid):
    p,shut,n,f,c,fc=h.surface(level)
    key,inverse=np.unique(np.c_[f.reshape(-1),fc.reshape(-1)],axis=0,return_inverse=True);inverse=inverse.reshape(-1,4)
    p,shut,n,uv=p[key[:,0]],shut[key[:,0]],n[key[:,0]],chart(c[key[:,1]])
    turn=lids(h,p,shut);lift=lifts(h,p,shut);light,facing=lidded(h,p,n,turn,lift,triangles(inverse));seen=np.maximum(sky(p,n,solid),SHUT_LID*light)
    # the hem of a lid faces down while open, and must still face the light when shut
    down=np.c_[0*turn,-np.sin(turn),np.cos(turn)];short=np.maximum(0,SHUT_FACES-(facing*down).sum(1))*(turn<-LID_LEAST);facing=unit(facing+down*short[:,None])
    # the edge of a lid lies against the ball, which hides the sky from its points but not from the lid between them
    for (c,r),rim in zip(h.eyes,h.rims):
        by=np.nonzero(np.linalg.norm(p-c,axis=1)<.03)[0];d=np.linalg.norm(p[by,None]-rim[None],axis=2).min(1);seen[by]=np.maximum(seen[by],RIM_SKY*smooth(RIM_WIDE,0,d))
        # what shows of an edge is never its back, neither open nor shut
        edge=by[d<RIM_WIDE]
        for a in (0*turn[edge],turn[edge]):
            ahead=np.c_[0*a,-np.sin(a),np.cos(a)];short=np.maximum(0,RIM_FACES-(facing[edge]*ahead).sum(1));facing[edge]=unit(facing[edge]+ahead*short[:,None])
    pack.add(p,facing,triangles(inverse),SKIN,uv,turn,np.minimum(mouth(p,seen),OPEN_SKIN),lift)
def ball(h,pack,solid,around,rings):
    reach=math.radians(105)
    for c,r in h.eyes:
        t=np.linspace(0,1,rings+1)[1:]**1.25*reach;a=np.arange(around)*2*math.pi/around
        d=np.concatenate([[[0,0,1]],np.stack([np.outer(np.sin(t),np.cos(a)),np.outer(np.sin(t),np.sin(a)),np.outer(np.cos(t),np.ones(around))],-1).reshape(-1,3)])
        at=lambda i,j:1+(i*around+j%around)
        f=[[0,at(0,j),at(0,j+1)] for j in range(around)]
        for i in range(rings-1):
            for j in range(around):f+=[[at(i,j),at(i+1,j),at(i+1,j+1)],[at(i,j),at(i+1,j+1),at(i,j+1)]]
        pack.add(c+d*r,d,np.array(f),EYE,None,0,sky(c+d*r,d,solid))
CORNER=(.001,.004,.10) # m between the edge and the ball: where the skin starts to lie flatter, where it is flattest; and by what share of the way in
LINING=(.0004,.16,.985) # m behind the edge of the lids, share of the way in, share of the ball's radius
SHUT_FACES=.2      # least part of a shut lid's shading normal that points ahead (estimate)
RIM_FACES=.35      # least part of a lid edge's shading normal that points ahead (estimate)
RIM_SKY,RIM_WIDE=.4,.0015 # least share of the sky at the edge of a lid (estimate), and m over which that ends
LINING_FACES=.3     # how much the wet skin in a corner of the eye turns away from straight ahead: light reaches it through the lids (estimate)
def lining(h,pack):
    """The wet pink skin from the edges of the lids back to the ball, which closes the corners of the eye."""
    p,_,_,f,c,fc=h.surface(1);i,first=np.unique(f,return_index=True);uv=chart(c)[fc.reshape(-1)[first]]
    for (eye,r),rim in zip(h.eyes,h.rims):
        k=len(rim)
        back=rim-[0,0,LINING[0]];far=smooth(CORNER[0],CORNER[1],np.linalg.norm(rim-eye,axis=1)-r)[:,None];d=unit(back+(eye+[0,0,r]-back)*(LINING[1]+CORNER[2]*far)-eye)
        q=np.concatenate([back,eye+d*r*LINING[2]]);n=unit(np.concatenate([d*LINING_FACES+[0,0,1],d*LINING_FACES+[0,0,1]]))
        g=[t for j in range(k) for t in ([j,(j+1)%k,k+(j+1)%k],[j,k+(j+1)%k,k+j])]
        own=uv[[np.linalg.norm(p[i]-x,axis=1).argmin() for x in rim]]
        shut=np.concatenate([np.where((h.tuck(rim,eye,r)!=rim).any(1)[:,None],h.tuck(rim,eye,r)-[0,0,LINING[0]],back),q[k:]])
        pack.add(q,n,np.array(g),SKIN,np.concatenate([own,own]),0,1,lifts(h,q,shut))
# Hair. Every strand is a flat ribbon of three to six points that follows the
# scalp at its own height, wide enough to stand for a lock of about ten hairs.
SHELL_BACK=.009    # m, the solid scalp starts this far above the hairline; skin.wgsl colours the skin before it
LOCKS_BACK=.013    # m, and under a cap the broad locks start this far above it
NAPE_FINE=.55       # share of their width that they lose down to the nape, which is clipped
SOLID=.99;FINE_BAND=.012 # share of cover inside the hairline, and m from there that the fine mesh reaches under the coarse one
LOCKS=32            # patterns of the lock's own shading (hairFinish in skin.wgsl)
SKULL_Z=-.004       # m, upright axis about which bearings round the head are taken
def ribbons(pack,paths,normals_,widths,code,rng,lid=0,ao=1,lift=0):
    """paths: strands, points, 3. widths: strands, points."""
    m,k,_=paths.shape
    along=np.gradient(paths,axis=1);side=unit(np.cross(normals_,along))
    p=np.stack([paths-side*widths[...,None]/2,paths+side*widths[...,None]/2],2).reshape(-1,3)
    n=np.repeat(unit(normals_).reshape(-1,3),2,0)
    lock=rng.integers(0,LOCKS,m)
    uv=np.stack(np.broadcast_arrays((lock[:,None,None]+np.array([.03,.97]))/LOCKS,np.linspace(.02,.98,k)[None,:,None]),-1).reshape(-1,2)
    first=(np.arange(m)[:,None]*k+np.arange(k-1)).reshape(-1)*2
    f=np.concatenate([np.stack([first,first+2,first+1],1),np.stack([first+1,first+2,first+3],1)])
    spread_=lambda a:np.repeat(np.broadcast_to(np.asarray(a,float).reshape(-1,1) if np.ndim(a) else a,(m,k)).reshape(-1),2)
    pack.add(p,n,f,code,uv,spread_(lid),spread_(ao),spread_(lift))
EAR_PART=.99        # share of the ear target's move past which a point is ear: the ear itself goes the whole way
PHOTO_SIDE=((.05,.058),(.238,.222)) # m from the middle and up: where the sides of the head begin
PHOTO_HAIR=(.138,.152) # m, height from which up the photographs say where hair grows; below it a collar can pass for hair
TEMPLE_BACK=.007    # m, how far behind that edge the solid scalp starts
TEMPLE_LEAN=.008    # m that edge moves back toward the ear on its way down
TEMPLE_FOOT=.166    # m, where the front edge of the sideburn ends
class Scalp:
    def __init__(self,h,rng):
        self.h=h;self.cut=h.p['hair'];self.rng=rng
        p,_,n,f,c,fc=h.surface(2);tri=triangles(f);self.seen=None
        if 'photo' in h.p: # the photographs know his hairline better than the numbers do
            self.uv=np.zeros((len(p),2));self.uv[f]=chart(c)[fc];d=np.load(source/h.p['photo'])
            self.seen=d['hair'].astype(float),d['looked'].astype(float)
            # The ear is the part of the mesh that MakeHuman's ear targets move.
            ear=np.zeros((len(h.cage[0]),3))
            for side in 'lr':d=np.linalg.norm(target(side+'-ear-trans-up'),axis=1);ear[:len(d)][d>EAR_PART*d.max()]=1
            for step in range(2):ear=subdivide(ear,*h.levels[step][1:])[0]
            self.on_ear=ear[:,0]>.3
        self.p,self.n,self.tri=p,n,tri;self.tree=cKDTree(p[np.unique(tri)]);self.ids=np.unique(tri)
        ear=p[(abs(p[:,0])>.081)&(p[:,1]<.215)&(p[:,1]>.12)];self.ear=ear[:,1:].mean(0)
        if self.seen is not None:q=p[self.on_ear];self.ear=(q[:,1:].min(0)+q[:,1:].max(0))/2
    @staticmethod
    def line(c):return c.get('hairline') or [.244+c['line']+d for d in (0,.002,.004,-.012,-.034)]
    def cover(self,p):
        """1 where hair grows, by bearing round the head and height, and never on an ear."""
        c=self.cut;x,y,z=p[:,0],p[:,1],p[:,2];b=np.arctan2(abs(x),z-SKULL_Z)
        # Heights of the hairline from the middle of the forehead round to the temple, then sideburn, ear, nape.
        line=self.line(c)
        knots=[0,.3,.6,.9,1.1,1.24,1.36,1.5,1.9,2.12,2.35,2.7,3.15]
        lows=[*line,.158,.152,.192,.192,.150,.118,.106,.104]
        low=np.interp(b,knots,lows)
        rough=.0016*np.sin(b*37+x*300)+.0012*np.sin(b*83+z*500)
        grown=smooth(-.0035,.0035,y-low-rough)
        if 'temple' in c: # the hair of the sides stands forward to an upright line down the temple
            grown=np.maximum(grown,smooth(-.0025,.0025,abs(x)-c['temple']-TEMPLE_LEAN*smooth(.215,.17,y)-rough)*smooth(-.004,.004,y-TEMPLE_FOOT-rough)*smooth(-.02,0,z))
        e=((z-self.ear[1]+.002)/.021)**2+((y-self.ear[0]-.001)/.033)**2
        grown=grown*smooth(.95,1.12,np.where(abs(x)>.055,e,9))
        if self.seen is None:return grown
        near=self.ids[self.tree.query(p)[1]];at=self.uv[near];side=self.seen[0].shape[0];i,j=(np.clip(at[:,::-1]*side,0,side-1).astype(int)).T
        photo,sure=(a[i,j] for a in self.seen);sure=sure*smooth(PHOTO_HAIR[0],PHOTO_HAIR[1],y)
        # Hair cut to the skin at the sides can pass for skin in a photograph, so there it may add hair and not take it.
        side=smooth(*PHOTO_SIDE[0],abs(x))*smooth(*PHOTO_SIDE[1],y)
        return np.maximum(grown*(1-sure)+smooth(.3,.7,photo)*sure,grown*side)*(1-self.on_ear[near])
    def dense(self,p,n):
        """Share of the full head of hair left on top, 1 at the sides."""
        thin=self.cut.get('thin',0)
        top=smooth(.55,.85,n[:,1])*smooth(-.05,.03,p[:,2]);front=smooth(.03,.055,p[:,2]-.35*abs(p[:,0]))
        return 1-thin*np.maximum(top,front)
    def flow(self,p,n):
        """The way the hair is combed, along the scalp: up and back off the forehead,
        across from the parting, and down at the sides and the back."""
        c=self.cut;s=np.sign(p[:,0]-c['part']);o=np.zeros(len(p));front=smooth(.035,.075,p[:,2]-.35*abs(p[:,0]))
        top=np.maximum(smooth(.42,.8,n[:,1]),front);back=smooth(-.02,-.075,p[:,2])
        if c['cut']=='side':
            near=np.exp(-abs(p[:,0]-c['part'])/.02)
            over=np.c_[s*(.75+.35*near),.55*front,-.6-.5*back]
        else:over=np.c_[.3*np.sign(p[:,0]),.5*front,-.45-.6*back]
        down=np.c_[o,o-1,-.42*(1-back)]
        d=over*top[:,None]+down*(1-top)[:,None]
        wild=.35 if c['cut']=='side' else .8
        swirl=wild*(.28*np.sin(p[:,0]*140+self.h.id)*np.cos(p[:,2]*120+2*self.h.id)+.2*np.sin(p[:,1]*190+p[:,2]*90))
        d=d+np.cross(n,d)*swirl[:,None]
        return unit(d-n*(d*n).sum(1)[:,None])
    def near(self,p):
        d,i=self.tree.query(p,k=3);w=1/np.maximum(d,1e-6);w/=w.sum(1)[:,None];i=self.ids[i]
        return (self.p[i]*w[:,:,None]).sum(1),unit((self.n[i]*w[:,:,None]).sum(1))
    def roots(self,count):
        a,b,c=(self.p[self.tri[:,k]] for k in range(3));middle=(a+b+c)/3
        area=np.linalg.norm(np.cross(b-a,c-a),axis=1)*self.cover(middle)
        t=self.rng.choice(len(area),count,p=area/area.sum());r=self.rng.random((count,2));r=np.where(r.sum(1,keepdims=True)>1,1-r,r)
        p=a[t]+(b[t]-a[t])*r[:,:1]+(c[t]-a[t])*r[:,1:]
        keep=self.rng.random(count)<self.cover(p)*self.dense(p,self.near(p)[1]);return p[keep]
    def grow(self,pack,count,points,width,capped,solid,near=True):
        rng=self.rng;c=self.cut;p=self.roots(count)
        if capped: # the broad locks start inside the hairline; the fine ones of edge() make the border
            p=p[p[:,1]<CAP_RIM+.006]
            if near:p=p[self.cover(p-[0,LOCKS_BACK,0])>.5]
        q,n=self.near(p);m=len(p);top=smooth(.35,.8,n[:,1]);front=smooth(.03,.085,p[:,2])*top
        edge=smooth(0,.03,np.linalg.norm(p-self.h.eyes[0][0]*[0,1,1],axis=1)-.06)
        nape=smooth(.165,.115,p[:,1])
        length=(c['side']+(c['top']-c['side'])*top)*(1-.45*nape)*rng.uniform(.75,1.15,m)
        loft=(.0024+c.get('loft',.0075)*top*(.55+.45*edge)+.002*front)*(1-.45*nape)*rng.uniform(.25,1,m)**.7
        if capped:loft=np.minimum(loft,.0028)
        path=np.zeros((m,points,3));face=np.zeros((m,points,3));at=p.copy();step=length/(points-1)
        turn=rng.normal(0,.07 if c['cut']=='side' else .16,m)
        for k in range(points):
            t=k/(points-1);q,n=self.near(at)
            rise=.0004+loft*(1-(1-t)**2.2)*(1-.28*t*t) if c['cut']=='side' or capped else .0004+loft*(1-(1-t)**1.6)
            path[:,k]=q+n*rise[:,None];face[:,k]=n
            d=self.flow(q,n);d=unit(d+np.cross(n,d)*turn[:,None]);at=q+d*step[:,None]
        if capped:
            high=path[...,1]>CAP_RIM-.004;wide=np.hypot(path[...,0]/(CAP[0]-.0012),path[...,2]/(CAP[1]-.0012));path[...,[0,2]]/=np.where(high,np.maximum(1,wide),1)[...,None]
        if self.seen is not None: # no strand lies across an ear
            clear=~self.on_ear[self.ids[self.tree.query(path.reshape(-1,3))[1]]].reshape(m,points).any(1);path,face,loft=path[clear],face[clear],loft[clear];m=len(path)
        t=np.linspace(0,1,points);taper=np.interp(t,[0,.3,.7,1],[.75,1,.8,.12])
        w=width*taper*rng.uniform(.6,1.25,m)[:,None]
        if capped:w*=1-NAPE_FINE*smooth(.15,.115,path[...,1])
        depth=.5+.5*np.clip((loft/np.maximum(loft.max(),1e-6)),0,1)
        ao=np.linspace(.55,1,points)[None]*depth[:,None]
        self.shade(pack,path,face,w,ao)
    def shade(self,pack,path,face,w,ao):
        m,k,_=path.shape;before=pack.count
        ribbons(pack,path,face,w,HAIR,self.rng);pack.rows[-1]['c'][:,1]=np.round(255*np.repeat(ao.reshape(-1),2))
    def edge(self,pack,count,capped):
        """Short fine hairs along the hairline, so that it has no border."""
        rng=self.rng;p=self.roots(count*14);g=self.cover(p);p=p[(g<.75)|(rng.random(len(p))<.02)];p=p[p[:,1]<(CAP_RIM-.004 if capped else 9)][:count];q,n=self.near(p);m=len(p)
        joints=2 if capped else 3;path=np.zeros((m,joints,3));face=np.zeros((m,joints,3));at=p-self.flow(q,n)*.003;L=rng.uniform(.004,.008,m) if capped else rng.uniform(.007,.013,m);turn=rng.normal(0,.25,m)
        for k in range(joints):
            q,n=self.near(at);path[:,k]=q+n*(.0003+.0007*k);face[:,k]=n;d=self.flow(q,n);at=q+unit(d+np.cross(n,d)*turn[:,None])*(L/(joints-1))[:,None]
        self.shade(pack,path,face,(.0002 if capped else .0003)*np.array([1,.2] if capped else [.7,1,.2])[None]*np.ones((m,1)),np.full((m,joints),.85))
    def under(self,pack,level,capped,band=None):
        """The scalp itself in the colour of the hair, lifted a little, under the strands."""
        p,_,n,f,_,_=self.h.surface(level);g=self.cover(p);tri=triangles(f)
        keep=(g[tri].max(1)>.02)&(self.dense(p,n)[tri].min(1)>.6)
        g=g*self.cover(p-[0,SHELL_BACK,0])
        if 'temple' in self.cut:g=g*self.cover(p-np.sign(p[:,:1])*[TEMPLE_BACK,0,0])
        keep&=g[tri].max(1)>.02
        if capped:g=g*self.cover(p+[0,-.002,SHELL_BACK]);keep&=g[tri].max(1)>.02
        if capped:keep&=p[tri][:,:,1].min(1)<CAP_RIM+.012
        if band is not None: # fine at the hairline only, coarse where locks cover it all
            solid=g[tri].min(1)>SOLID
            if band:edge=cKDTree(p[(g<=SOLID)&(p[:,1]<CAP_RIM+.012)]);keep&=edge.query(p[tri].mean(1))[0]<FINE_BAND
            else:keep&=solid
        q,ids,m,h=compact(p,tri[keep],n,g)
        # It comes up through the skin along the hairline, which leaves a clean edge.
        lift=-.0014+smooth(.15,.95,h)*smooth(.6,.85,self.dense(q,m))*(.0026+.0035*smooth(.35,.8,m[:,1])*(0 if capped else 1))
        b=np.arctan2(q[:,0],q[:,2]-SKULL_Z)
        pack.add(q+m*lift[:,None],m,ids,HAIR,np.c_[(b/math.tau+.5)*.98+.01,np.clip((q[:,1]-.08)/.24,0,1)],LID_RANGE,.55)
CAP_RIM=.214;CAP=(.0895,.1235) # m, the cloth cap of models/closeout.mjs
LASH_FROM=.12       # radians the edge of a lid turns in a blink, where lashes begin
LASHES=(90,.0046,.00009) # how many on an upper lid, and m long and wide (estimates, for fair men)
BY_NOSE=.45         # how far the hairs by the nose stand up on such a brow, of upright (from the photographs, by eye)
# On a brow that is already in the photograph: fine short hairs, laid along it and nearly side by side, so that they
# run into the paint. How many near and far (times the root of the brow's weight), m wide, points; share of the full
# length; how far the two rows, the tufts and single hairs lean out of line, radians; share of strays. By eye.
OWN_BROW=((620,.00009,2),(60,.0006,2));OWN_LONG=.66;OWN_ROWS,OWN_TUFTS,OWN_LOOSE,OWN_BOW=.2,.04,.07,.07;OWN_STRAYS=.03
BROW_AT=.0335 # m from the middle to an eye whose brow is 39.5 mm long
def face_hair(h,pack,rng,near):
    p,shut,n,f,_,_=h.surface(3);used=np.unique(f);p,shut,n=p[used],shut[used],n[used];turn=lids(h,p,shut);lift=lifts(h,p,shut)
    front=(p[:,2]>.045);tree=cKDTree(p[front][:,:2]);b=h.p['brow']
    own='line' in b;count,width,points=OWN_BROW[0 if near else 1] if own else (1150,.00015,4) if near else (90,.0007,2)
    rows,tufts,loose,strays,bowed,long=(OWN_ROWS,OWN_TUFTS,OWN_LOOSE,OWN_STRAYS,OWN_BOW,OWN_LONG) if own else (.5,.12,.12,.06,.16,1)
    for side,(c,r) in zip((1,-1),h.eyes):
        m=int(count*(b['weight']**.5 if own else b['weight']));t=rng.beta(1.15,1.25,m)
        x=c[0]+side*(-.0175+.0395*t)*abs(c[0])/BROW_AT;arch=.0205+b['rise']+.0036*np.sin(np.clip(.28+t*.97,0,1)*math.pi*.62)-.0035*smooth(.6,1,t)-.002*smooth(.35,0,t)
        # The skin of the crew is from photographs, with their brows in it: the hairs stand on those, from end to end.
        if own:line=np.array(b['line'][0 if side==1 else 1])/1000;out=line[0,0]+(line[-1,0]-line[0,0])*t;x=c[0]+side*out;arch=np.interp(out,*line.T)
        # Two rows grow into each other: the lower one up and out, the upper one down
        # and out. By the nose the hairs stand upright. Tufts part a little, and the
        # border is of short fine hairs, so that the brow has no outline.
        thick=(.0042*(1-smooth(.5,1,t))+.0014)*min(1.15,b['weight']**.5)*smooth(-.05,.16,t+.05)
        row=rng.uniform(-1,1,m);phase=2*math.pi*(t*17+.18*np.sin(26*t+side));row+=.14*np.sin(52*t+side)
        gap=smooth(.2,1,-np.cos(phase))*(.3+.45*smooth(.45,.05,t));rim=smooth(.5,1.05,abs(row))
        keep=rng.random(m)>np.maximum(gap,.45*rim);t,x,arch,thick,row,phase,rim=[q[keep] for q in (t,x,arch,thick,row,phase,rim)];m=len(t)
        y=c[1]+arch+row*thick
        i=np.nonzero(front)[0][tree.query(np.c_[x,y])[1]];root_=p[i];up=smooth(.34,.0,t)*(BY_NOSE if own else 1);stray=rng.random(m)<strays
        lay=1.25*up+(1-up)*(.08-rows*row-.42*smooth(.55,1,t))+tufts*np.sin(phase)+rng.normal(0,loose,m)*np.where(stray,2.6,1) # radians above level, outward
        if own:out=side*(x-c[0]);lay+=np.arctan((np.interp(out+.003,*line.T)-np.interp(out-.003,*line.T))/.006) # they lie along the brow
        d=np.c_[side*np.cos(lay),np.sin(lay),np.full(m,-.1)];d=unit(d-n[i]*(d*n[i]).sum(1)[:,None])
        length=long*(.0072-.0014*t)*rng.uniform(.65,1.1,m)*(1-.55*rim);s=np.linspace(0,1,points);fine=1-.45*rim
        bow=np.cross(n[i],d)*(rng.normal(0,.09,m)-side*bowed*np.sign(row)*(1-up))[:,None]
        path=root_[:,None]+d[:,None]*(length[:,None]*s)[...,None]+bow[:,None]*(length[:,None]*s*s)[...,None]+n[i][:,None]*(.0002+.0007*np.sin(s*2.2))[None,:,None]
        # Follow the curve of the brow round to the temple.
        flat=path.reshape(-1,3);j=cKDTree(p).query(flat)[1];under=((flat-p[j])*n[j]).sum(1);flat+=n[j]*np.maximum(0,.00025-under)[:,None]
        ribbons(pack,flat.reshape(path.shape),np.repeat(n[i][:,None],points,1),width*np.interp(s,[0,.5,1],[.8,1,.2])[None]*(rng.uniform(.7,1.2,m)*fine)[:,None],FINE,rng)
        if not near:continue
        local=p-c;angle=np.arctan2(local[:,1],local[:,2]);close=np.linalg.norm(local,axis=1)<r+.0022
        for upper,many,size in ((True,LASHES[0],LASHES[1]),): # those of the lower lid are too fine to see from where anyone stands
            mine=np.isin(used,h.hems[0 if side==1 else 1])&(turn<-LASH_FROM)&(local[:,2]>0);xs=local[mine,0]
            if mine.sum()<8:print(h.name,'no lid margin',upper,mine.sum());continue
            lo,hi=np.percentile(xs,[4,96]);bins=np.linspace(lo,hi,26);line=[]
            for a,z_ in zip(bins[:-1],bins[1:]):
                these=np.nonzero(mine)[0][(xs>=a)&(xs<z_)]
                if len(these):line.append(these[(angle+turn)[these].argmin() if upper else (angle[these]).argmax()])
            line=np.array(line);u=np.sort(rng.uniform(0,len(line)-1.001,many));k0=u.astype(int);w=(u-k0)[:,None];off=lift[line[k0]]*(1-w[:,0])+lift[line[k0+1]]*w[:,0]
            root_=p[line[k0]]*(1-w)+p[line[k0+1]]*w;lid=turn[line[k0]]*(1-w[:,0])+turn[line[k0+1]]*w[:,0]
            out=unit(root_-c);root_=root_+out*.0004;fan=(u/len(line)-.5)*2
            bend=np.linspace(0,1,4)
            aim=np.c_[fan*.55,np.full(many,-.12 if upper else -.35),np.ones(many)];curl=np.c_[fan*.2,np.full(many,.95 if upper else -.35),np.full(many,.25)]
            aim+=rng.normal(0,.09,aim.shape);L=(size*(.72+.28*(1-fan**2))*rng.uniform(.75,1.1,many))[:,None,None]
            path=root_[:,None]+L*(unit(aim)[:,None]*bend[None,:,None]+unit(curl)[:,None]*(bend**2)[None,:,None]*.45)
            ribbons(pack,path,np.repeat(unit(np.c_[fan*.3,np.full(many,.9),np.full(many,.4)])[:,None],4,1),LASHES[2]*np.array([1,.8,.5,.15])[None]*np.ones((many,1)),FINE,rng,lid,.3,off)
def hair(h,capped,near,solid):
    rng=np.random.default_rng(1969+h.id);pack=Pack(h.id);s=Scalp(h,rng);crop=h.p['hair']['cut']=='crop' and not capped
    # A crop is the colour of the scalp (scalpHair in skin.wgsl) with short fine strands on it.
    if not crop and near and capped:s.under(pack,2,capped,True);s.under(pack,1,capped,False)
    elif not crop:s.under(pack,2 if near else 0,capped)
    if near:s.edge(pack,2000 if capped else 2600,capped)
    if near:s.grow(pack,1700 if capped else h.p['hair'].get('strands',4600),3 if crop or capped else 4,.0006 if crop else .0014 if capped else .001,capped,solid)
    else:s.grow(pack,260 if capped else 620,3,.0012 if crop else .0044,capped,solid,False)
    return pack
# Hair out from under the communications cap (models/pressure.mjs). It starts under the white strip a little to
# his left, lies along the cap's edge and sweeps almost level to his right temple: AS11-37-5528, 6900844 and
# 69PC-377. In the photographs of Aldrin and Collins in the cap none shows. Head frame, m, read off by eye.
CAP_EDGE=((0,.036,.055),(.267,.257,.226)) # m from the middle, and height of the edge of the cap there
FRINGED={'commander':dict(start=(-.024,.022),stop=(-.050,-.034),deep=.019,under=.007,lift=.0019,
    layers=((130,.0019,.35,.6),(430,.0006,1,1)))} # strands, their width, the share of the lift they lie at, and how far down they reach
FRINGE_POINTS=9
def fringe(h):
    rng=np.random.default_rng(5528);c=FRINGED[h.name];pack=Pack(h.id);s=Scalp(h,rng);k=FRINGE_POINTS;t=np.linspace(0,1,k)[None]
    for m,width,high,far in c['layers']:
        low=far*rng.beta(1,1.9,m) # 0 at the cap's edge, 1 at the lowest hair on the forehead: few are low, so the edge is thin
        first=rng.uniform(*c['start'],m)*(1-low)+c['start'][1]*low;last=rng.uniform(*c['stop'],m)
        first=np.maximum(first,last+.028);reach=1-.45*low*rng.random(m) # the low ones end at different places
        u=t*reach[:,None];x=first[:,None]+(last-first)[:,None]*u
        tuft=.0011*np.sin(low[:,None]*31+u*2.2) # strands gather in tufts
        y=np.interp(abs(x),*CAP_EDGE)+c['under']-(c['under']+c['deep']*low[:,None])*smooth(0,.72,u)*(1-.55*smooth(.72,1,u))+tuft*u
        q=np.c_[x.ravel(),y.ravel(),np.full(m*k,.09)];q,n=s.near(q)
        for _ in range(4):q,n=s.near(np.c_[x.ravel(),y.ravel(),q[:,2]])
        lift=.0005+c['lift']*high*(np.sin(math.pi*np.clip(.15+.8*u,0,1))*rng.uniform(.4,1,m)[:,None]).ravel()
        w=width*np.interp(t,[0,.3,.7,1],[.8,1,.6,.05])*rng.uniform(.7,1.2,m)[:,None]
        s.shade(pack,(q+n*lift[:,None]).reshape(m,k,3),n.reshape(m,k,3),w,np.broadcast_to(np.interp(t,[0,.3,1],[.65,.95,1]),(m,k))*(.85+.15*high))
    return pack
CAPPED=('leader','helper','technician') # the closeout team keeps its cloth caps on
def table():
    v=lambda a:'vec4f('+','.join('%.6g'%x for x in a)+')'
    rows=[]
    for name in order:
        h=built[name] if name in built else Head(name);p=h.p
        rows.append('  Head('+','.join([v([*h.eyes[0][0],h.eyes[0][1]]),v([*h.eyes[1][0],h.eyes[1][1]]),v([*p['tone'],p['beard']]),
            v([*p['hair']['colour'],p['hair']['grey']]),v([*p['brow']['colour'],p['lines']]),v([*p['iris'],cell(name)]),v(Scalp.line(p['hair'])[:4]),v([Scalp.line(p['hair'])[4],p['hair'].get('thin',0),p['hair'].get('fill',.8),float(p['hair']['cut']=='crop')]),v([p['brow']['rise'],p['brow']['weight'],p['hair'].get('temple',1),float('photo' in p)])])+'),')
    (root/'src/gpu/heads.wgsl').write_text("""// Written by scripts/heads.py from models/heads.json. Do not edit.
// Eye centres and radii in metres, then linear colours: skin and stubble,
// hair and its share of grey, brows and strength of lines, iris and skin map,
// heights of the hairline from the middle of the forehead to the temple, share
// thinned on top, strength of the hair's colour in the scalp, and 1 for a crop, then how far the brows are
// moved up in metres, how full they are, how far out the hair of the temple begins, and 1 where the skin map
// is from photographs of the man himself, which have his brows, beard, freckles and hair in them.
struct Head{left:vec4f,right:vec4f,skin:vec4f,hair:vec4f,brow:vec4f,iris:vec4f,line:vec4f,crown:vec4f,arch:vec4f}
const headLidRange=%g;
const headLiftRange=%g; // of the distance from the level axis of an eye, in the fourth byte of the normal
const headCount=%d;
const heads=array<Head,headCount>(
%s
);
"""%(LID_RANGE,LIFT_RANGE,len(order),'\n'.join(rows)))
SKINS=['young','second','middle','old']
OWN=['commander','pilot','lander'] # whose skin is from photographs of himself: a quarter of the map each, the rest share the last
def cell(name):return OWN.index(name) if 'photo' in heads[name] else len(OWN)+SKINS.index(heads[name]['skin'])
built={}
if __name__=='__main__':
    args=argparse.ArgumentParser();args.add_argument('--maps',action='store_true');args.add_argument('--no-meshes',action='store_true');args.add_argument('--fringes',action='store_true',help='only the hair under the caps');args.add_argument('head',nargs='*');args=args.parse_args()
    catalogue=json.loads((models/'manifest.json').read_text())
    for name in ([] if args.no_meshes else args.head or order):
        h=built[name]=Head(name);title=name.capitalize()
        if name in FRINGED:catalogue['fringe'+title]=fringe(h).write('fringe'+title)
        if args.fringes:continue
        p,_,_,f,_,_=h.surface(1);solid=trimesh.Trimesh(p,triangles(f),process=False)
        for tail,level,around,rings,near in (('',1,40,22,True),('Far',0,14,7,False)):
            pack=Pack(h.id);skin(h,pack,level,solid);ball(h,pack,solid,around,rings)
            if near:lining(h,pack)
            face_hair(h,pack,np.random.default_rng(1900+h.id),near)
            catalogue['head'+title+tail]=pack.write('head'+title+tail)
            catalogue['hair'+title+tail]=hair(h,name in CAPPED,near,solid).write('hair'+title+tail)
    (models/'manifest.json').write_text(json.dumps(catalogue,indent=2)+'\n')
    if not args.fringes:table()
    if args.maps:
        import heads_maps
