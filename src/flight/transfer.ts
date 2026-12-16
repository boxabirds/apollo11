import { EARTH, MOON, type Orbit } from './dynamics.ts'
import { DEG, TAU } from './math.ts'
import {a as equator,j2} from './earthFigure.ts'
import {moonAt,sunAt,dot,velocity,cross,magnitude,type Motion,type XYZ} from './ephemeris.ts'
export {moonAt}

export const GET = {
  tli: 9856.2, csm: 11824.6, extract: 15419.1, clearance: 16801.8, outboundFix: 96298.7,
  loi: 272990.4, loi2: 288696.8, undock: 360720, doi: 365774, pdi: 369185.1,
  touchdown: 369940, eva: 393849, liftoff: 447720.8, csi: 451175.5, cdh: 454669.6, tpi: 457431.8,
  tpf: 459969.8, station: 460325.3, dock: 460980,
  discard: 468571.2, finalSep: 469801, tei: 487422.3, inboundFix: 541797.4, sm: 701352.7, entry: 702185.7, splash: 703115,
} as const
export const LB = .45359237
export const SPS = { thrust: 91190, isp: 314.5, load: 40803*LB }
export const CSM = 63473*LB
export const LM = 33294.5*LB
export const CM = 12095.5*LB
export interface Pulse extends XYZ {at:number,span:number}
export interface VectorState extends Motion {pulse?:Pulse}
export function toOrbit(p:Motion,sign=1):Orbit {
  const r=magnitude(p),w=velocity(p)
  return {r,theta:Math.atan2(p.y,p.x)*sign,u:dot(p,w)/r,v:magnitude(cross(p,w))/r}
}
export function relative(a:Motion,b:Motion,scale=-1):VectorState {
  return {x:a.x+scale*b.x,y:a.y+scale*b.y,z:a.z+scale*b.z,
    vx:a.vx+scale*b.vx,vy:a.vy+scale*b.vy,vz:a.vz+scale*b.vz}
}

// Earth-centred mean equator of launch. Both distant bodies accelerate
// Earth as well as the spacecraft. Subtract the acceleration of the origin.
const solarMu=1.32712440018e20
const inverseCube=(r2:number)=>1/(r2*Math.sqrt(r2))
function force(x:number,y:number,z:number,m:XYZ,s:XYZ,command?:Pulse){
  const dx=m.x-x,dy=m.y-y,dz=m.z-z
  const sx=s.x-x,sy=s.y-y,sz=s.z-z
  const r2=x*x+y*y+z*z
  const e=-EARTH.mu*inverseCube(r2)
  const b=e*(1.5*j2*equator*equator/r2)
  const g=e+b*(1-5*z*z/r2)
  const l=MOON.mu*inverseCube(dx*dx+dy*dy+dz*dz)
  const a=MOON.mu*inverseCube(dot(m,m))
  const u=solarMu*inverseCube(sx*sx+sy*sy+sz*sz)
  const v=solarMu*inverseCube(dot(s,s))
  let ax=g*x+l*dx-a*m.x+u*sx-v*s.x
  let ay=g*y+l*dy-a*m.y+u*sy-v*s.y
  let az=(g+2*b)*z+l*dz-a*m.z+u*sz-v*s.z
  if(command){
    ax+=command.x/command.span
    ay+=command.y/command.span
    az+=command.z/command.span
  }
  return {x:ax,y:ay,z:az}
}

export function transfer(p:VectorState,t:number,dt:number,moon=moonAt(t),command?:Pulse) {
  const h=dt*.5,m=moonAt(t+h),s=sunAt(t+h)
  const {x,y,z,vx,vy,vz}=p
  const k1=force(x,y,z,moon,sunAt(t),command)
  const k2=force(x+h*vx,y+h*vy,z+h*vz,m,s,command)
  const k3=force(x+h*(vx+h*k1.x),y+h*(vy+h*k1.y),z+h*(vz+h*k1.z),m,s,command)
  const k4=force(x+dt*(vx+h*k2.x),y+dt*(vy+h*k2.y),z+dt*(vz+h*k2.z),moonAt(t+dt),sunAt(t+dt),command)
  p.x+=dt*(vx+dt*(k1.x+k2.x+k3.x)/6)
  p.y+=dt*(vy+dt*(k1.y+k2.y+k3.y)/6)
  p.z+=dt*(vz+dt*(k1.z+k2.z+k3.z)/6)
  p.vx+=dt/6*(k1.x+2*k2.x+2*k3.x+k4.x)
  p.vy+=dt/6*(k1.y+2*k2.y+2*k3.y+k4.y)
  p.vz+=dt/6*(k1.z+2*k2.z+2*k3.z+k4.z)
}

// Shorten each RK4 step near a body. Split at both ends of every
// finite burn, even when the player crosses it in one display frame.
export function propagate(p:VectorState,t0:number,t1:number,limit=240) {
  for(let t=t0;t<t1;){
    const m=moonAt(t)
    const pulse=p.pulse
    const left=pulse?pulse.at+pulse.span-t:Infinity
    const waiting=pulse&&pulse.at>t+1e-8
    const boundary=waiting?pulse.at-t:left>1e-8?left:Infinity
    const step=Math.min(boundary,limit,t1-t,.008*Math.sqrt(Math.hypot(p.x-m.x,p.y-m.y,p.z-m.z)**3/MOON.mu),
      .008*Math.sqrt(magnitude(p)**3/EARTH.mu))
    transfer(p,t,step,m,waiting||left<=1e-8?undefined:pulse)
    if(pulse&&left-step<1e-8)delete p.pulse
    t+=step
  }
  return p
}
export function flightPath(s: Orbit) {
  return Math.atan2(s.u, s.v) / DEG
}
export function relativeBurn(s: Orbit, dv: number, directionDeg: number) {
  s.u += Math.sin(DEG*directionDeg)*dv
  s.v += Math.cos(DEG*directionDeg)*dv
}
export function timeToAngle(n: number, phi: number) {
  return ((phi % TAU + TAU) % TAU) / n
}
