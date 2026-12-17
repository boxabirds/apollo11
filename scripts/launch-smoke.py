# Smoke of the Saturn V launch at Pad 39A, solved once offline.
#   uv run --python 3.12 --with torch --with numpy scripts/launch-smoke.py feeds.json out/
# feeds.json comes from scripts/launch-smoke-feeds.mts: the game's own thrust
# rise, climb and wind. An incompressible flow on a uniform grid in site axes
# (+X north, +Y up from the launcher deck, +Z east, metres): the exhaust
# enters at the deflector under the launcher and leaves by both ends of the
# flame trench. After release a growing share strikes the deck instead.
# Advection is MacCormack, the pressure solve multigrid. Everything here is
# an estimate fitted to photographs. Nothing was measured in 1969 but the
# thrust, the trench and the wind. See docs/audit/launch.md section 7.
import json,math,os,sys,time
import numpy as np
import torch
import torch.nn.functional as F

dev=torch.device('mps' if torch.backends.mps.is_available() else 'cpu')
feeds=json.load(open(sys.argv[1]))
out=sys.argv[2]
os.makedirs(out,exist_ok=True)
opt=dict(a.split('=') for a in sys.argv[3:])
H=float(opt.get('h',4))                    # cell, metres
SPAN=(1280.,512.,640.)                     # north, up, east
NX,NY,NZ=(int(round(s/H/32))*32 for s in SPAN)
X0,Y0,Z0=-NX*H/2,-33.,-NZ*H/2
DT=float(opt.get('dt',.04))
T0,T1=-6.4,float(opt.get('end',60))
padGround,padTop,trenchFloorY,trenchHalf=-31.95,-14.31,-27.11,8.84
launcher=(-15.,37.1,21.4,.2)               # south, north, half width, top (world/padFloor.ts)
# Exhaust that reaches each trench mouth at full thrust, m3/s. The order is
# that of some 13,000 kg/s from five F-1s, hot and mixed with steam, less a
# part: this solver has one density, and a jet of light gas at the true
# flow and speed carries less momentum than it would here.
trenchFlow=float(opt.get('flow',40000))
# Once the vehicle is clear the plume is wider than the launcher's opening and
# part of it strikes the deck: gas that leaves sideways all round, with the
# steam of the deck water, and then rises. Nothing is driven downward.
deckSpeed=float(opt.get('deck',42))        # m/s outward at the foot of the plume
deckLift=float(opt.get('lift',6))          # m/s upward there
deckSmoke=float(opt.get('psmoke',.3));deckHeat=float(opt.get('pheat',.7))
deckHalf=8.                                # half width of the foot, metres
# The gas is far hotter than the air and stays lighter than it however much
# it is diluted: at inlet heat it is hotness+1 times as warm as the air, and
# its lift is g*(1-1/(1+hotness*heat)). There is no weight on the smoke. The
# true figure is several times higher: liftRate below adds lift of its own, and
# the two together are fitted to the height of the cloud in the photographs.
hotness=float(opt.get('hot',.6))
gravity=9.81
cooling=float(opt.get('cool',200))          # s, radiative and evaporative loss
confine=float(opt.get('conf',.4))
burning=float(opt.get('burn',1.5))       # s for which the gas stays bright enough to see as fire

def axis(n,o):return o+(torch.arange(n,device=dev,dtype=torch.float32)+.5)*H
ys,zs,xs=torch.meshgrid(axis(NY,Y0),axis(NZ,Z0),axis(NX,X0),indexing='ij')
def trench_floor(x):
  crest=lambda at:torch.clamp(padTop-(-59.5-at)*.0494,min=padGround)
  north=torch.where(x<92,torch.full_like(x,trenchFloorY),torch.clamp(trenchFloorY+(-32.5-trenchFloorY)*(x-92)/43,min=padGround))
  apron=trenchFloorY+(crest(torch.tensor(-135.,device=dev))-trenchFloorY)*(-68.6-x)/(135-68.6)
  south=torch.where(x>-135,apron,torch.where(x>-420,crest(x),torch.full_like(x,padGround)))
  return torch.where(x>=-68.6,north,south)
def ground(x,z):
  wide=z.abs()
  mound=padTop-17.64*torch.clamp(torch.maximum((x.abs()-59.5)/32.5,(wide-51)/27),min=0)
  ramp=torch.where((x<-20)&(x>-420),-14.427-17.783*torch.clamp(torch.maximum((-60-x)/360,(wide-26)/45),0,1),torch.full_like(x,padGround))
  g=torch.maximum(torch.maximum(mound,ramp),torch.full_like(x,padGround))
  return torch.where((wide<trenchHalf)&(x.abs()<135),trench_floor(x),g)
soil=ground(xs,zs)
solid=ys<soil
solid|=(xs>launcher[0])&(xs<launcher[1])&(zs.abs()<launcher[2])&(ys>padTop)&(ys<launcher[3])
# Inlets are solid cells that carry a velocity. A face between one and
# the air takes that velocity, so the projection must let the gas out.
deflector=(xs.abs()<8)&(zs.abs()<trenchHalf)&(ys>trenchFloorY)&(ys<padTop)
solid|=deflector
foot=(xs.abs()<deckHalf)&(zs.abs()<deckHalf)&(ys>launcher[3])&(ys<launcher[3]+2*H)
solid|=foot
outward=torch.stack([xs,torch.zeros_like(xs),zs])/torch.clamp(torch.sqrt(xs*xs+zs*zs),min=1)
fluid=(~solid).float()
# The umbilical tower is a lattice: it lets the gas through and slows it.
tower=((xs>19)&(xs<35)&(zs.abs()<8)&(ys>launcher[3])&(ys<launcher[3]+116)).float()
towerDrag=float(opt.get('drag',6))         # 1/s
# Open area of one side of the deflector block on this grid.
mouthArea=float(((xs>0)&(xs<H)&deflector).sum())*H*H
trenchSpeed=trenchFlow/mouthArea
print('grid',NX,NY,NZ,'cell',H,'mouth area',mouthArea,'trench speed',round(trenchSpeed,1),flush=True)

# Hot smoke does not sink. Eddies at this cell size would still carry the rim of
# a billow down, so smoke outside the trench and the foot of the plume resists
# downward motion and the return flow has to go through clear air.
free=~(((zs.abs()<trenchHalf+H)&(ys<padTop)&(xs.abs()<135))|foot)
liftRate=float(opt.get('nosink',10))       # 1/s
def buoyed(u,rho):
  hold=((rho-.0015)/.004).clamp(0,1)*free*(1-math.exp(-liftRate*DT))
  u[1]=torch.where(u[1]<0,u[1]*(1-hold),u[1])
  return u
def lerp_table(t,key):
  return float(np.interp(t,feeds['t'],feeds[key]))
wind=np.array(feeds['wind'])
height=(ys-padGround).clamp(min=0).cpu().numpy()
windN=torch.tensor(np.interp(height,wind[:,0],wind[:,1]),device=dev,dtype=torch.float32)
windE=torch.tensor(np.interp(height,wind[:,0],wind[:,2]),device=dev,dtype=torch.float32)

# Multigrid for sum over faces of w*(p_neighbour-p)=b. w is 0 at a wall
# and 1 elsewhere. Outside the sides and the top the pressure is zero.
def shifts(p):
  q=F.pad(p[None,None],(1,1,1,1,1,1))[0,0]
  return q[1:-1,1:-1,2:],q[1:-1,1:-1,:-2],q[1:-1,2:,1:-1],q[1:-1,:-2,1:-1],q[2:,1:-1,1:-1],q[:-2,1:-1,1:-1]
def weights(m):
  # North and south faces, east and west, up and down. Open if both cells are air.
  w=[a*m for a in shifts(m)]
  # Open boundary at the four sides and the top, wall at the bottom.
  w[0][:,:,-1]=m[:,:,-1];w[1][:,:,0]=m[:,:,0];w[2][:,-1,:]=m[:,-1,:];w[3][:,0,:]=m[:,0,:];w[4][-1]=m[-1]
  return w
def coarsen(w):
  xr,xl,zr,zl,yr,yl=w
  pool=lambda a,k:F.avg_pool3d(a[None,None],k)[0,0]
  return [pool(xr[:,:,1::2],(2,2,1)),pool(xl[:,:,0::2],(2,2,1)),pool(zr[:,1::2,:],(2,1,2)),pool(zl[:,0::2,:],(2,1,2)),pool(yr[1::2],(1,2,2)),pool(yl[0::2],(1,2,2))]
levels=[]
w=weights(fluid)
while True:
  diag=sum(w)
  inv=torch.where(diag>0,1/torch.clamp(diag,min=1e-6),torch.zeros_like(diag))
  iy,iz,ix=torch.meshgrid(*[torch.arange(n,device=dev) for n in diag.shape],indexing='ij')
  red=((ix+iy+iz)%2==0).float()
  levels.append((w,inv,red,diag))
  if min(diag.shape)<=4 or any(n%2 for n in diag.shape):break
  w=coarsen(w)
def apply(level,p):
  w,inv,red,diag=level
  s=shifts(p)
  return sum(a*b for a,b in zip(w,s))
def smooth(level,p,b,sweeps,forward=True):
  w,inv,red,diag=level
  for _ in range(sweeps):
    for colour in ((red,1-red) if forward else (1-red,red)):
      p=p+colour*((apply(level,p)-b)*inv-p)*(diag>0)
  return p
def vcycle(k,p,b):
  level=levels[k]
  if k==len(levels)-1:return smooth(level,smooth(level,p,b,12),b,12,False)
  p=smooth(level,p,b,2)
  r=b-(apply(level,p)-level[3]*p)
  rc=4*F.avg_pool3d(r[None,None],2)[0,0]
  e=vcycle(k+1,torch.zeros_like(rc),rc)
  p=p+F.interpolate(e[None,None],scale_factor=2,mode='nearest')[0,0]
  return smooth(level,p,b,2,False)
# Conjugate gradients on the positive form of the same system, with one
# V-cycle as the preconditioner. The V-cycle alone does not converge
# around the walls, where the coarse grids only approximate them.
def solve(p,b,iterations):
  A=lambda q:levels[0][3]*q-apply(levels[0],q)
  r=(-b-A(p))*fluid
  z=vcycle(0,torch.zeros_like(r),-r)*fluid
  d=z.clone();rz=(r*z).sum()
  for _ in range(iterations):
    Ad=A(d)*fluid
    alpha=rz/torch.clamp((d*Ad).sum(),min=1e-20)
    p=p+alpha*d;r=r-alpha*Ad
    z=vcycle(0,torch.zeros_like(r),-r)*fluid
    new=(r*z).sum()
    d=z+(new/torch.clamp(rz,min=1e-20))*d;rz=new
  return p
# Cell-centred velocity u[3,NY,NZ,NX] as (north, up, east).
base=torch.stack([xs*0+torch.arange(NX,device=dev)[None,None,:],zs*0+torch.arange(NZ,device=dev)[None,:,None],ys*0+torch.arange(NY,device=dev)[:,None,None]],-1)
scale=torch.tensor([2/(NX-1),2/(NZ-1),2/(NY-1)],device=dev)
def sample(f,pos,mode='bilinear'):
  return F.grid_sample(f[None],(pos*scale-1)[None],mode=mode,padding_mode='border',align_corners=True)[0]
def trace(u,dt):
  # Index-space displacement: x from north, y(H) from east, z(D) from up.
  v=torch.stack([u[0],u[2],u[1]],-1)*(dt/H)
  mid=base-.5*v
  um=sample(u,mid)
  return base-torch.stack([um[0],um[2],um[1]],-1)*(dt/H)
def advect(f,u,dt):
  back=trace(u,dt)
  first=sample(f,back)
  again=sample(first,trace(u,-dt))
  best=first+.5*(f-again)
  hi=sample(F.max_pool3d(f[None],3,1,1)[0],back,'nearest')
  lo=-sample(F.max_pool3d(-f[None],3,1,1)[0],back,'nearest')
  return torch.where((best>hi)|(best<lo),first,best)
def curl(u):
  d=lambda a,dim:(torch.roll(a,-1,dim)-torch.roll(a,1,dim))/(2*H)
  # dims: 0 up(y), 1 east(z), 2 north(x)
  return torch.stack([d(u[2],0)-d(u[1],1),d(u[0],1)-d(u[2],2),d(u[1],2)-d(u[0],0)])
def ramp(a,b,x):
  k=min(1,max(0,(x-a)/(b-a)));return k*k*(3-2*k)
def wobble(t,k):
  return sum(math.sin(t*f+k*p)/n for f,p,n in ((2.3,1.7,1),(5.1,4.1,2),(11.7,2.9,3),(23.9,5.3,4)))/2.08

wind3=torch.stack([windN,torch.zeros_like(windN),windE])
u=wind3*fluid
sponge=48.                              # metres from an open boundary
edge=torch.minimum(torch.minimum(xs-X0,-X0-xs),torch.minimum(torch.minimum(zs-Z0,-Z0-zs),Y0+NY*H-ys))
keep=1-.25*(1-(edge/sponge).clamp(0,1))**2
limit=1.3*max(trenchSpeed,deckSpeed)
print('trench',trenchSpeed,'m/s',flush=True)
rho=torch.zeros_like(fluid)
temp=torch.zeros_like(fluid)
fire=torch.zeros_like(fluid)
wet=torch.zeros_like(fluid)             # the part of the smoke that is steam from the deck water
p=torch.zeros_like(fluid)
north=(xs>0).float()
t=T0
step=0
dumpEvery=float(opt.get('every',.2))
frames=[]
began=time.time()
def dump(t):
  occupied=(rho>.0006)
  if not bool(occupied.any()):return
  def span(dims,n):
    line=occupied.any(dims).nonzero()
    return max(0,int(line.min())-3),min(n,int(line.max())+4)
  y0,y1=span((1,2),NY);z0,z1=span((0,2),NZ);x0,x1=span((0,1),NX)
  y0=0
  k=2 if (y1-y0)*(z1-z0)*(x1-x0)>3.0e6 else 1
  cut=lambda a:a[...,y0:y0+(y1-y0)//k*k,z0:z0+(z1-z0)//k*k,x0:x0+(x1-x0)//k*k]
  pack=torch.cat([cut(rho)[None],cut(fire)[None],cut(u),cut(wet)[None]])
  # Averages over air only, so the ground does not thin the smoke on it.
  air=cut(fluid)[None]
  if k>1:
    pack=F.avg_pool3d(pack*air,k)/torch.clamp(F.avg_pool3d(air,k),min=.125)
    air=(F.avg_pool3d(air,k)>0).float()
  name='f%06d.npz'%round((t-T0)*1000)
  np.savez(os.path.join(out,name),f=pack.half().cpu().numpy(),air=air[0].bool().cpu().numpy(),
    lo=[X0+x0*H,Y0+y0*H,Z0+z0*H],cell=H*k,t=t)
  frames.append(name)
while t<T1+1e-6:
  if abs((t-T0)/dumpEvery-round((t-T0)/dumpEvery))<1e-4:dump(t)
  feed=lerp_table(t,'trench');deck=lerp_table(t,'pad')
  # Inlet values. Each end of the trench and each side of the deck has its own unsteadiness.
  vn=trenchSpeed*feed*(1+.3*wobble(t,1));vs=trenchSpeed*feed*(1+.3*wobble(t,2))
  inlet=torch.zeros_like(u)
  inlet[0]=deflector*(north*vn-(1-north)*vs)
  inlet[2]=deflector*trenchSpeed*feed*.25*(north*wobble(t*1.3,3)+(1-north)*wobble(t*1.3,4))
  flutter=1+.35*(torch.sin(torch.atan2(zs,xs)*3+4*wobble(t,5))*wobble(t,6)+.5*torch.sin(torch.atan2(zs,xs)*2+1+t))
  inlet+=foot*(outward*deckSpeed*flutter);inlet[1]+=foot*deckLift
  inlet=torch.where(foot[None],inlet*deck,inlet)
  u=advect(u,u,DT)
  scal=advect(torch.stack([rho,temp,fire,wet]),u,DT)
  rho,temp,fire=scal[0].clamp(min=0),scal[1].clamp(min=0),scal[2].clamp(min=0)*math.exp(-DT/burning)
  wet=scal[3].clamp(min=0)
  temp=temp*math.exp(-DT/cooling)
  u[1]+=DT*gravity*(1-1/(1+hotness*temp))
  if confine>0:
    wv=curl(u);mag=torch.sqrt((wv*wv).sum(0)+1e-12)
    d=lambda a,dim:(torch.roll(a,-1,dim)-torch.roll(a,1,dim))/(2*H)
    n=torch.stack([d(mag,2),d(mag,0),d(mag,1)]);n=n/torch.clamp(torch.sqrt((n*n).sum(0)),min=1e-6)
    u+=DT*confine*H*torch.stack([n[1]*wv[2]-n[2]*wv[1],n[2]*wv[0]-n[0]*wv[2],n[0]*wv[1]-n[1]*wv[0]])
  # Open sides and top: ease back to the wind there, or the boundary feeds itself.
  u=wind3+(u-wind3)*keep
  # Nothing in this flow is faster than what enters it.
  fast=torch.sqrt((u*u).sum(0))
  u=u*torch.clamp(limit/torch.clamp(fast,min=1e-6),max=1.)
  u=u*(1-tower*min(1.,towerDrag*DT))
  u=buoyed(u,rho)*fluid+inlet
  struck=foot*min(1.,deck*8)
  rho=rho*fluid+struck*deckSmoke+deflector*min(1.,feed*6)
  wet=wet*fluid+struck*deckSmoke
  temp=temp*fluid+struck*deckHeat+deflector*min(1.,.35+.65*feed)*(feed>0)
  fire=fire*fluid+struck+deflector*min(1.,.5+.5*feed)*(feed>0)
  # Projection. Face velocities are means of the two cells, or the wall's own.
  def face(c,dim):
    a=u[c];b=torch.roll(a,-1,dim);ma=fluid;mb=torch.roll(fluid,-1,dim)
    f=torch.where((ma>0)&(mb>0),.5*(a+b),torch.where(ma>0,b,a))
    return f
  fx,fy,fz=face(0,2),face(1,0),face(2,1)
  # The last face in each direction lies on the open boundary: take the cell's own value.
  fx[:,:,-1]=u[0][:,:,-1];fz[:,-1,:]=u[2][:,-1,:];fy[-1]=u[1][-1]
  lx=torch.roll(fx,1,2);lx[:,:,0]=u[0][:,:,0]
  lz=torch.roll(fz,1,1);lz[:,0,:]=u[2][:,0,:]
  ly=torch.roll(fy,1,0);ly[0]=0
  b=(fx-lx+fz-lz+fy-ly)*fluid
  p=solve(p,b,int(opt.get('cycles',4)))
  wxr,wxl,wzr,wzl,wyr,wyl=levels[0][0]
  sx=shifts(p)
  gx=.5*(wxr*(sx[0]-p)+wxl*(p-sx[1]))
  gz=.5*(wzr*(sx[2]-p)+wzl*(p-sx[3]))
  gy=.5*(wyr*(sx[4]-p)+wyl*(p-sx[5]))
  u=buoyed(u-torch.stack([gx,gy,gz])*fluid,rho)
  if step%int(opt.get("log",50))==0:
    r=(b-(apply(levels[0],p)-levels[0][3]*p))*fluid
    hot=int(torch.sqrt((u*u).sum(0)).argmax());where=(round(float(xs.flatten()[hot])),round(float(ys.flatten()[hot])),round(float(zs.flatten()[hot])))
    print('t %.2f step %d  %.0fs  max|u| %.0f  div %.3f -> %.4f  smoke %.0f'%(t,step,time.time()-began,float(u.abs().max()),float(b.abs().mean()),float(r.abs().mean()),float(rho.sum())*H**3/1e6),'at',where,flush=True)
    if not math.isfinite(float(u.abs().max())):sys.exit('diverged')
  t+=DT;step+=1
json.dump(dict(frames=frames,h=H,dt=DT,options=opt),open(os.path.join(out,'frames.json'),'w'))
print('done',len(frames),'frames in',round(time.time()-began),'s')
