import {clamp,G0,smooth,TAU} from './math.ts'
import {lee,windSpeed} from './sea.ts'
import {mainsArea,recoveryAir} from './entryMotion.ts'

// NVR-6431, figs 12 & 13, dimensions in inches. The lift point of a
// deployed parachute is represented by the centre of its skirt opening.
// A unilateral riser joins this point to the CM. Cloth and entrained-air
// masses are separate, so an empty wet canopy does not weigh a tonne.
export const mainRiser=121.5*.0254, drogueRiser=380*.0254
export const mainLines=120*.3048, drogueLines=403.5*.0254
export const mainRadius=720*.0254*.5, drogueRadius=144*.0254*.5
export const pilotHeight=58*.3048
export const riserHeight=2.338,riserOffset=.737
const fabricMass=127*.45359237
export const cloth=fabricMass
export const fullSpan=mainRiser+Math.sqrt(mainLines**2-mainRadius**2)
const rho=recoveryAir(0).rho
const cdA=mainsArea/3
export const spring=33100, damper=3270
const strain=(.5*rho*cdA*8.67**2-fabricMass*G0)/spring
export const poleLength=fullSpan-strain

// The cluster spreads enough for the skirts to touch without overlapping.
export function opening(i:number,open:number,main=true,time=0){
  const theta=TAU*i/(main?3:2)+(main?-1.33:.52)+.085*Math.sin(time*.42)
  const spread=(main?11.44:2.18)*open
  const span=(main?mainRiser:drogueRiser)+Math.sqrt((main?mainLines:drogueLines)**2-((main?mainRadius:drogueRadius)*open)**2)
  const x=Math.sin(theta)*spread,z=Math.cos(theta)*spread
  const y=Math.sqrt(span*span-spread*spread)
  return {x,y,z}
}

export function initialChute(i:number,x:number,y:number,z:number,sink:number,time=0){
  const r=opening(i,1,true,time)
  return {
    x:r.x+x,y:r.y+y,z:r.z+z,
    vx:windSpeed*lee.x,vy:-sink,vz:windSpeed*lee.z,
    ax:x,ay:y,az:z,ux:windSpeed*lee.x,uy:-sink,uz:windSpeed*lee.z,
    area:1,q:.5*rho*sink**2,tension:strain*spring,wet:0,landed:-1
  }
}
/** The same canopy, taken over from the descent with the place, speed and pull it had. */
export function carriedChute(at:Point,v:Point,anchor:Point,end:Point,tension:number){
  return {x:at.x,y:at.y,z:at.z,vx:v.x,vy:v.y,vz:v.z,ax:anchor.x,ay:anchor.y,az:anchor.z,ux:end.x,uy:end.y,uz:end.z,
    area:1,q:.5*rho*v.y**2,tension,wet:0,landed:-1}
}
export type Chute=ReturnType<typeof initialChute>
type Point={x:number,y:number,z:number}
export function chuteStep(p:Chute,a:Point,v:Point,free:boolean,t:number,dt:number,water:number){
  // For indefinite delays in manual recovery the collapsed fabric
  // continues to drift. A cut end keeps its velocity and pays out.
  const dx=p.x-a.x,dy=p.y-a.y,dz=p.z-a.z
  const length=Math.max(.01,Math.hypot(dx,dy,dz))
  const nx=dx/length,ny=dy/length,nz=dz/length
  const vx=windSpeed*lee.x-p.vx,vy=-p.vy,vz=windSpeed*lee.z-p.vz
  const rise=(p.vx-v.x)*nx+(p.vy-v.y)*ny+(p.vz-v.z)*nz
  const stretch=length-poleLength
  const speed=Math.hypot(vx,vy,vz)
  const pressure=.5*rho*speed**2
  p.q=pressure
  const radius=Math.sqrt(p.area)*mainRadius
  const wet=smooth(-.22,.84,water-p.y+radius*Math.sqrt(Math.max(0,1-ny*ny)))
  p.wet=Math.max(wet,p.wet)
  if(p.wet>.12&&p.landed<0)p.landed=t
  p.tension=free||stretch<=0?0:Math.max(0,spring*stretch+damper*rise)
  // Skirt collapses when the lines go slack. Recovery of projected
  // area under renewed load is pressure limited. The air in a dome
  // contributes inertia but no weight. Leakage and added mass are
  // engineering estimates, not a resolved turbulent flow field.
  const support=free?0:smooth(0,7420,p.tension)
  const fill=(1-p.wet)*support*smooth(1.1,22,pressure)
  p.area+=(fill-p.area)*(1-Math.exp(-dt*(p.wet*3.4+(fill>p.area?2.7:.74))))
  const mass=fabricMass+.52*rho*(2*Math.PI/3)*mainRadius**3*p.area**1.5
  const force=.5*rho*(5+cdA*p.area)*speed
  const wetFx=1447*p.wet
  const ay=clamp((water-p.y)*2130-675*p.vy,0,6600)*p.wet
  // Semi-implicit velocity drag is well conditioned as wet mass changes.
  const accel=dt/mass
  p.vx+=(force*vx-nx*p.tension-wetFx*p.vx)*accel/(1+(force+wetFx)*accel)
  p.vz+=(force*vz-nz*p.tension-wetFx*p.vz)*accel/(1+(force+wetFx)*accel)
  p.vy+=(force*vy-ny*p.tension-fabricMass*G0+ay)*accel/(1+force*accel)
  p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt
  if(!free){
    p.ax=a.x;p.ay=a.y;p.az=a.z;p.ux=v.x;p.uy=v.y;p.uz=v.z
  }else{
    const drag=p.ay<water?5:.27
    const wind=p.ay<water?.16:windSpeed
    p.ux+=(wind*lee.x-p.ux)*dt*drag
    p.uz+=(wind*lee.z-p.uz)*dt*drag
    p.uy+=dt*(-G0-drag*p.uy)
    p.ax+=dt*p.ux;p.ay=Math.max(water-.1,p.ay+dt*p.uy);p.az+=dt*p.uz
    // A free bridle can no longer act on the hull.
    const l=Math.hypot(p.x-p.ax,p.y-p.ay,p.z-p.az)
    if(l>fullSpan){
      const k=1-fullSpan/l
      p.ax+=(p.x-p.ax)*k;p.ay+=(p.y-p.ay)*k;p.az+=(p.z-p.az)*k
    }
  }
  return {x:nx*p.tension,y:ny*p.tension,z:nz*p.tension}
}
