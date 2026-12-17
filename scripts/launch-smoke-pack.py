# Pack the solver's frames (scripts/launch-smoke.py) for the game.
#   uv run --python 3.12 --with torch --with numpy --with pillow --with scipy scripts/launch-smoke-pack.py out/ public/assets/world/launch-smoke.bin feeds=feeds.json
# Each frame becomes one grey WebP: the slices of its smoke and heat
# volumes side by side, and of its velocity at half size. The file is a
# 32-bit header length, a JSON header and the images end to end.
import io,json,math,os,struct,sys
import numpy as np
import torch
import torch.nn.functional as F
from PIL import Image
from scipy import ndimage

src,dst=sys.argv[1],sys.argv[2]
opt=dict(a.split('=') for a in sys.argv[3:])
dev=torch.device('mps' if torch.backends.mps.is_available() else 'cpu')
NX,NY,NZ=(int(v) for v in opt.get('dims','128,48,64').split(','))   # north, up, east
quality=int(opt.get('q',78))
start=-6.4
# Share of exhaust at the middle of the band in which the image pass puts
# the surface (floorLevel and relief in src/gpu/launchCloud.wgsl).
surfaceShare=10**(-3*(1-.45))
# Seconds between frames: close together while the fronts are fast.
# The cloud nears the solver's ceiling after 48 s, and the open boundary bends the flow.
def schedule(end):
  t=start;out=[]
  while t<=end+1e-6:
    out.append(round(t,3))
    t+=.2 if t<-3.6-1e-6 else .4 if t<14-1e-6 else .8 if t<26-1e-6 else 2
  return out
meta=json.load(open(os.path.join(src,'frames.json')))
have={round(start+int(n[1:7])/1000,3):n for n in meta['frames']}
times=[t for t in schedule(float(opt.get('end',48))) if t in have]
cols=lambda n,w:max(1,768//w)
def tiles(vol):
  # vol[y,z,x] in 0..1 to rows of slices, lowest first.
  n,h,w=vol.shape;c=cols(n,w);rows=-(-n//c)
  sheet=np.zeros((rows*h,c*w),np.uint8)
  for k in range(n):sheet[(k//c)*h:(k//c+1)*h,(k%c)*w:(k%c+1)*w]=vol[k]
  return sheet
def resample(f,dims):
  # Average down to no finer than the target, then interpolate.
  k=[max(1,int(a//b)) for a,b in zip(f.shape[1:],dims)]
  if max(k)>1:f=F.avg_pool3d(f[None],k,ceil_mode=True)[0]
  return F.interpolate(f[None],size=dims,mode='trilinear',align_corners=False)[0]
# The cloud as the game's default camera sees it, with the mean of the image
# pass's detail (src/gpu/launchCloud.wgsl: profileFloor, erosion, sharpen,
# flameThin, eyeClear, and the extinction in src/gpu/launchCloud.ts).
views={v['t']:v for v in json.load(open(opt['feeds']))['view']} if 'feeds' in opt else {}
meanCut,erosion,floor,sharpen,extinction=.45,.6,.2,.36,.5
eyeClear=(5.,48.)
flameFoot=12.   # metres
W,Hh=160,104
smoothstep=lambda a,b,x:(lambda k:k*k*(3-2*k))(((x-a)/(b-a)).clamp(0,1))
def density(smoke,lo,size,p,far):
  q=(p-lo)/size*2-1
  g=torch.stack([q[...,0],q[...,2],q[...,1]],-1).reshape(1,1,1,-1,3)
  s=F.grid_sample(smoke[None],g,mode='bilinear',padding_mode='zeros',align_corners=False)[0,:,0,0].reshape(2,*p.shape[:-1])**2
  d=(1-torch.log(s[0].clamp(min=1e-3))/math.log(1e-3)).clamp(0,1)
  least=erosion*meanCut
  left=(((d-floor)/(1-floor)-least)/(1-least)).clamp(0,1)
  return extinction*left**sharpen*(left>0)*(1-.92*smoothstep(.04,.22,s[1]))*smoothstep(*eyeClear,far)
def seen(smoke,lo,size,v):
  """Share of light lost on the way to the engines and the flame, and the share of the picture held by smoke adrift in it."""
  t3=lambda a:torch.tensor(a,device=dev,dtype=torch.float32)
  lo,size,eye,engines=t3(lo),t3(size),t3(v['eye']),t3(v['engines'])
  # Engine section, nozzles and the first 25 m of flame above the deck.
  # The foot of the flame, within flameFoot of the deck, may stand in smoke.
  marks=[y for y in (8.,0.,-6.,-12.,-18.,-25.) if y>=0 or float(engines[1])+y>flameFoot]
  veil=[]
  for y in marks:
    to=engines+t3([0,y,0])-eye;far=to.norm();n=max(8,int(far/2))
    s=(torch.arange(n,device=dev)+.5)/n*(far-9)   # up to the edge of the stage and the flame
    veil.append(1-math.exp(-float(density(smoke,lo,size,eye+to/far*s[:,None],s).sum()*(far-9)/n)))
  fw=t3(v['forward']);right=torch.linalg.cross(fw,t3([0.,1,0]));right=right/right.norm();up=torch.linalg.cross(right,fw)
  k=math.tan(math.radians(v['fov']/2))
  vv,uu=torch.meshgrid(torch.linspace(1,-1,Hh,device=dev),torch.linspace(-1,1,W,device=dev),indexing='ij')
  dirs=fw+right*(uu*k*W/Hh)[...,None]+up*(vv*k)[...,None];dirs=dirs/dirs.norm(dim=-1,keepdim=True)
  tau=torch.zeros(Hh,W,device=dev);ds=4.
  for i in range(140):
    s=torch.tensor((i+.5)*ds,device=dev)
    p=eye+dirs*s
    tau+=density(smoke,lo,size,p,s)*ds*(p[...,1]>-32)
  alpha=(1-torch.exp(-tau)).cpu().numpy()
  parts,n=ndimage.label(alpha>.5)
  adrift=sum(int((parts==c).sum()) for c in range(1,n+1) if not (parts[-1]==c).any())
  return [round(x,3) for x in veil],adrift/(W*Hh),alpha
billow=16.                # metres
trenchHalf,padTop=8.84,-14.31
def fall(f,air,lo,cell,t):
  ny,nz,nx=f.shape[1:]
  ax=lambda n,o:o+(torch.arange(n,device=dev)+.5)*cell
  Y,Z,X=torch.meshgrid(ax(ny,lo[1]),ax(nz,lo[2]),ax(nx,lo[0]),indexing='ij')
  there=(f[0]>surfaceShare)&(air>0)
  driven=((Z.abs()<trenchHalf+cell)&(Y<padTop+cell)&(X.abs()<140))|((X.abs()<14)&(Z.abs()<14))
  early=have.get(round(t-1,3))
  if not early:return dict(rise=0,riseNear=0,sinking=0)
  z=np.load(os.path.join(src,early))
  old=torch.tensor(z['f'][:1].astype(np.float32),device=dev);c0=float(z['cell']);l0=[float(v) for v in z['lo']]
  o=old.shape[1:]
  g=torch.stack([(X-l0[0])/(o[2]*c0),(Z-l0[2])/(o[1]*c0),(Y-l0[1])/(o[0]*c0)],-1)*2-1
  was=F.grid_sample(old[None],g[None],mode='nearest',padding_mode='zeros',align_corners=False)[0,0]>surfaceShare
  here=(there&was&~driven).float()
  mean=lambda m:float((f[3]*m).sum()/m.sum()) if float(m.sum())>20 else 0.
  near=here*((X>-45)&(X<60)&(Z.abs()<45)&(Y<70)).float()
  k=max(1,round(billow/cell));k+=1-k%2
  part=F.avg_pool3d(here[None,None],k,1,k//2)[0,0]
  flow=F.avg_pool3d((f[3]*here)[None,None],k,1,k//2)[0,0]/part.clamp(min=1e-3)
  bad=((flow<-1)&(part>.5)&(here>0)).cpu().numpy()
  parts,n=ndimage.label(bad)
  big=max(np.bincount(parts.ravel())[1:],default=0)*cell**3/billow**3 if n else 0
  return dict(rise=round(mean(here),2),riseNear=round(mean(near),2),sinking=round(float(big),2))
shots=[]
frames=[];blobs=[];at=0;report=[]
for t in times:
  if t<=start:continue
  z=np.load(os.path.join(src,have[t]))
  f=torch.tensor(z['f'].astype(np.float32),device=dev)
  air=torch.tensor(z['air'],device=dev).float()
  cell=float(z['cell']);lo=[float(v) for v in z['lo']]
  ny,nz,nx=f.shape[1:]
  # The ground model in the game is not this grid. Carry the smoke one cell
  # into the solid so that no gap shows where they differ, but not into the
  # launcher: the gas burning in the trench below would show on its face.
  air0=air.clone()
  ax=lambda n,o:o+(torch.arange(n,device=dev)+.5)*cell
  Y,Z,X=torch.meshgrid(ax(ny,lo[1]),ax(nz,lo[2]),ax(nx,lo[0]),indexing='ij')
  launcher=(X>-15-cell)&(X<37.1+cell)&(Z.abs()<21.4+cell)&(Y>-14.31)&(Y<.2)
  grown=F.max_pool3d((f[:2]*air)[None],3,1,1)[0]
  f[:2]=torch.where(air[None]>0,f[:2],grown*~launcher)
  # Does it rise? Hot gas may go down only where the engines drive it: in the
  # trench and at the foot of the plume. Elsewhere, where there has been
  # smoke for a second, take the mean over a billow of about 15 m.
  sink=fall(f,air0,lo,cell,t)
  smoke=resample(f[:2].clamp(0,1),(NY,NZ,NX)).clamp(0,1).sqrt()
  flow=resample(f[2:5],(NY//2,NZ//2,NX//2))
  # Share of the smoke that is steam, carried on smoothly past its edge.
  wet=resample(torch.stack([f[5],f[0]]),(NY//2,NZ//2,NX//2))
  soft=F.avg_pool3d(wet[None],3,1,1)[0]+.02*F.avg_pool3d(wet[None],7,1,3)[0]
  steam=(soft[0]/soft[1].clamp(min=1e-5)).clamp(0,1)
  speed=max(1.,float(flow.abs().max()))
  code=(flow/speed);code=.5+.5*code.sign()*code.abs().sqrt()
  s8=(smoke*255+.5).byte().cpu().numpy();v8=(code*255+.5).clamp(0,255).byte().cpu().numpy()
  parts=[tiles(s8[0]),tiles(s8[1])]+[tiles(v8[i]) for i in range(3)]+[tiles((steam*255+.5).byte().cpu().numpy())]
  width=max(p.shape[1] for p in parts)
  sheet=np.concatenate([np.pad(p,((0,0),(0,width-p.shape[1]))) for p in parts])
  buf=io.BytesIO();Image.fromarray(sheet,'L').save(buf,'WEBP',quality=quality,method=6)
  blob=buf.getvalue()
  # What the lossy coding costs, in levels of 255.
  back=np.asarray(Image.open(io.BytesIO(blob)).convert('L')).astype(int)
  report.append(float(np.abs(back-sheet).mean()))
  # What the tests hold the cloud to: how much of it is in one piece with
  # the ground, how far it reaches north and south, how high it stands.
  body=(smoke[0]**2>surfaceShare).cpu().numpy()
  # The two jets are one fire: they part at the deflector, which is solid here.
  put=lambda n,o,size:o+(np.arange(n)+.5)/n*size
  yy,zz,xx=np.meshgrid(put(NY,lo[1],ny*cell),put(NZ,lo[2],nz*cell),put(NX,lo[0],nx*cell),indexing='ij')
  body|=(np.abs(xx)<16)&(np.abs(zz)<trenchHalf)&(yy>-27.11)&(yy<padTop)
  parts,count=ndimage.label(body)
  sizes=np.bincount(parts.ravel())[1:] if count else np.array([0])
  loose=1-sizes.max()/max(1,body.sum())
  grounded=bool(count and (parts[:3]==1+sizes.argmax()).any())
  held=np.nonzero(body)
  step=[nx*cell/NX,ny*cell/NY,nz*cell/NZ]
  extent=dict(south=lo[0],north=lo[0],top=lo[1])
  if body.any():extent=dict(south=lo[0]+held[2].min()*step[0],north=lo[0]+(held[2].max()+1)*step[0],top=lo[1]+(held[0].max()+1)*step[1])
  sight={}
  view=views.get(t)
  if view:
    veil,adrift,alpha=seen(smoke,lo,[nx*cell,ny*cell,nz*cell],view)
    sight=dict(eye=[round(x,1) for x in view['eye']],engines=max(veil[:2]),flame=max(veil[2:],default=0),adrift=round(adrift,4))
    if 'sheet' in opt and abs(t-round(t))<.01:
      im=Image.fromarray((alpha*255).astype(np.uint8)).resize((W*2,Hh*2));shots.append(np.pad(np.asarray(im),2,constant_values=128))
      print(t,'rise',sink['rise'],'near',sink['riseNear'],'sinking',sink['sinking'],'veil',veil,'adrift',round(adrift,4),'top',round(extent['top']))
  frames.append(dict(**sight,**sink,loose=round(float(loose),4),grounded=grounded,**{k:round(v,1) for k,v in extent.items()},t=t,lo=[round(v,2) for v in lo],size=[round(nx*cell,2),round(ny*cell,2),round(nz*cell,2)],speed=round(speed,2),at=at,bytes=len(blob)))
  blobs.append(blob);at+=len(blob)
rows=lambda n,w:-(-n//cols(n,w))
header=dict(version=2,dims=[NX,NY,NZ],flow=[NX//2,NY//2,NZ//2],columns=[cols(NY,NX),cols(NY//2,NX//2)],
  rows=[rows(NY,NX),rows(NY//2,NX//2)],start=start,frames=frames,
  source='scripts/launch-smoke.py '+' '.join(k+'='+v for k,v in meta['options'].items()))
text=json.dumps(header,separators=(',',':')).encode()
text+=b' '*(-(len(text)+4)%4)
with open(dst,'wb') as o:
  o.write(struct.pack('<I',len(text)));o.write(text)
  for b in blobs:o.write(b)
print(len(frames),'frames',round(os.path.getsize(dst)/1e6,2),'MB','mean coding error',round(float(np.mean(report)),2),'of 255, largest image',max(len(b) for b in blobs))
if shots:
  cols6=6;rows6=-(-len(shots)//cols6);shots+=[np.zeros_like(shots[0])]*(rows6*cols6-len(shots))
  Image.fromarray(np.concatenate([np.concatenate(shots[r*cols6:(r+1)*cols6],1) for r in range(rows6)])).save(opt['sheet'])
