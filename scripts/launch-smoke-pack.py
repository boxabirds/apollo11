# Pack the solver's frames (scripts/launch-smoke.py) for the game.
#   uv run --python 3.12 --with torch --with numpy --with pillow --with scipy scripts/launch-smoke-pack.py out/ public/assets/world/launch-smoke.bin
# Each frame becomes one grey WebP: the slices of its smoke and heat
# volumes side by side, and of its velocity at half size. The file is a
# 32-bit header length, a JSON header and the images end to end.
import io,json,os,struct,sys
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
def schedule(end):
  t=start;out=[]
  while t<=end+1e-6:
    out.append(round(t,3))
    t+=.2 if t<-3.6-1e-6 else .4 if t<14-1e-6 else .8 if t<26-1e-6 else 2
  return out
meta=json.load(open(os.path.join(src,'frames.json')))
have={round(start+int(n[1:7])/1000,3):n for n in meta['frames']}
times=[t for t in schedule(float(opt.get('end',60))) if t in have]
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
frames=[];blobs=[];at=0;report=[]
for t in times:
  if t<=start:continue
  z=np.load(os.path.join(src,have[t]))
  f=torch.tensor(z['f'].astype(np.float32),device=dev)
  air=torch.tensor(z['air'],device=dev).float()
  cell=float(z['cell']);lo=[float(v) for v in z['lo']]
  ny,nz,nx=f.shape[1:]
  # The ground model in the game is not this grid. Carry the smoke a
  # little way into the solid so that no gap shows where they differ.
  for _ in range(3):
    grown=F.max_pool3d((f[:2]*air)[None],3,1,1)[0]
    f[:2]=torch.where(air[None]>0,f[:2],grown);air=F.max_pool3d(air[None,None],3,1,1)[0,0]
  smoke=resample(f[:2].clamp(0,1),(NY,NZ,NX)).clamp(0,1).sqrt()
  flow=resample(f[2:5],(NY//2,NZ//2,NX//2))
  speed=max(1.,float(flow.abs().max()))
  code=(flow/speed);code=.5+.5*code.sign()*code.abs().sqrt()
  s8=(smoke*255+.5).byte().cpu().numpy();v8=(code*255+.5).clamp(0,255).byte().cpu().numpy()
  parts=[tiles(s8[0]),tiles(s8[1])]+[tiles(v8[i]) for i in range(3)]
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
  parts,count=ndimage.label(body)
  sizes=np.bincount(parts.ravel())[1:] if count else np.array([0])
  loose=1-sizes.max()/max(1,body.sum())
  grounded=bool(count and (parts[:3]==1+sizes.argmax()).any())
  held=np.nonzero(body)
  step=[nx*cell/NX,ny*cell/NY,nz*cell/NZ]
  extent=dict(south=lo[0],north=lo[0],top=lo[1])
  if body.any():extent=dict(south=lo[0]+held[2].min()*step[0],north=lo[0]+(held[2].max()+1)*step[0],top=lo[1]+(held[0].max()+1)*step[1])
  frames.append(dict(loose=round(float(loose),4),grounded=grounded,**{k:round(v,1) for k,v in extent.items()},t=t,lo=[round(v,2) for v in lo],size=[round(nx*cell,2),round(ny*cell,2),round(nz*cell,2)],speed=round(speed,2),at=at,bytes=len(blob)))
  blobs.append(blob);at+=len(blob)
rows=lambda n,w:-(-n//cols(n,w))
header=dict(version=1,dims=[NX,NY,NZ],flow=[NX//2,NY//2,NZ//2],columns=[cols(NY,NX),cols(NY//2,NX//2)],
  rows=[rows(NY,NX),rows(NY//2,NX//2)],start=start,frames=frames,
  source='scripts/launch-smoke.py '+' '.join(k+'='+v for k,v in meta['options'].items()))
text=json.dumps(header,separators=(',',':')).encode()
text+=b' '*(-(len(text)+4)%4)
with open(dst,'wb') as o:
  o.write(struct.pack('<I',len(text)));o.write(text)
  for b in blobs:o.write(b)
print(len(frames),'frames',round(os.path.getsize(dst)/1e6,2),'MB','mean coding error',round(float(np.mean(report)),2),'of 255, largest image',max(len(b) for b in blobs))
