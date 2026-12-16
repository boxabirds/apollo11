import {atmosphere,EARTH,type Orbit} from './dynamics.ts'
import {DEG,G0,angle,interpolate,smooth} from './math.ts'
import {CM,LB} from './transfer.ts'
import { EI, entryFix, entryGamma, entrySpeed, positionAt, a, e2, j2 } from './earthFigure.ts'
export { EI, entryFix, entryGamma, entrySpeed }

// NASA TN D-6725, table I. Wind-axis coefficients and angle of attack
// for the trimmed Apollo 11 CM, interpolated in Mach number.
const machGrid=[.4,.7,.9,1.1,1.2,1.35,1.65,2,2.4,3,4,10,29.5]
const cD=[.853,.98542,1.10652,1.1697,1.156,1.2788,1.2657,1.2721,1.2412,1.2167,1.2148,1.2246,1.2891]
const cL=[.24465,.26325,.32074,.49373,.47853,.56282,.55002,.53247,.50740,.47883,.44147,.42856,.38773]
const alpha=[167.14,164.38,161.70,154.87,155.13,154.01,153.22,153.14,153.62,154.14,156.12,156.79,160.06]
export const trimCoefficients=(mach:number)=>({
  cd:interpolate(mach,machGrid,cD),cl:interpolate(mach,machGrid,cL),alpha:interpolate(mach,machGrid,alpha)
})
const area=Math.PI*(154*.0254/2)**2
export const drogueAlt=24000*.3048,mainAlt=10000*.3048
const w=EARTH.omega
export const entryOrbit=():Orbit=>({
  r:EARTH.radius+EI,u:entrySpeed*Math.sin(entryGamma),v:entrySpeed*Math.cos(entryGamma),theta:0
})

// North, east and up speeds in a frame rotating with the ellipsoid.
export interface LocalMotion {lat:number,lon:number,h:number,n:number,e:number,u:number}
export function enter(o:Orbit,fix=entryFix):LocalMotion{
  const {lat,lon,hdg}=fix,h=o.r-EARTH.radius
  const east=(a/Math.sqrt(1-e2*Math.sin(lat)**2)+h)*w*Math.cos(lat)
  const tilt=lat-positionAt(lat,h).latitude
  const north=o.v*Math.cos(hdg)
  return {lat,lon,h,n:north*Math.cos(tilt)-o.u*Math.sin(tilt),e:o.v*Math.sin(hdg)-east,
    u:o.u*Math.cos(tilt)+north*Math.sin(tilt)}
}

// Approximate a warm marine troposphere under the standard stratosphere.
// Map true height to the pressure-altimeter reading. The derivative is
// needed for hydrostatic consistency of density and virtual temperature.
const dilation=.052
export function pressureAltitude(h:number){
  return h*(1-dilation*(1-smooth(10000,25000,h)))
}
export function recoveryAir(h:number){
  if(h>=25000)return atmosphere(h)
  const alt=pressureAltitude(h)
  const air=atmosphere(alt)
  const k=Math.max(0,(h-10000)/15000)
  const slope=1-dilation*(1-k*k*(3-2*k)-6*h*k*(1-k)/15000)
  const ratio=slope*((6356766+h)/(6356766+alt))**2
  return {p:air.p,rho:air.rho*ratio,t:air.t/ratio,sound:air.sound/Math.sqrt(ratio)}
}
export function surfaceWind(h:number){
  // Report §4.20 gives 18 knots at sea level. Approximate trade wind
  // direction and shear below cloud base. No historical sounding.
  const t=(1-smooth(1600,5500,h))*18*1852/3600
  return {n:-.5*t,e:-.866025404*t}
}
export const releaseDelay=.4, drogueDelay=1.6
export const sqFt=.3048**2
export const drogueArea=2*114*sqFt
export const mainsArea=3*4240*sqFt*.926
// NVR-6431 figures 3 and 13. Effective drag area comes from the reefing
// schedule. The timers start with tension on the suspension lines.
export function canopy(elapsed:number,main:boolean){
  if(elapsed<0)return 0
  if(!main){
    const t=elapsed-.58
    return (65*smooth(0,.91,t)+49*smooth(10,10.58,t))/114
  }
  const t=elapsed-1.39
  return (280*smooth(0,1.16,t)+800*smooth(6,6.95,t)+3160*smooth(10,11.3,t))/4240
}
export function parachuteArea(drogue:number,mains:number){
  if(mains<0)return drogueArea*canopy(drogue,false)
  return mainsArea*(canopy(mains,true)+canopy(mains-.083,true)+canopy(mains-.166,true))/3
}
// Table A-I gives CM weight at events, including the propellant dump.
// Infer the jettisoned assembly from the residual between EI and
// drogue after CM RCS expenditure and the integrated aft-shield loss.
export const forwardAssembly=149.01
export function vehicleMass(cover:number,drogue:number,mains:number,lost:number,legacy=false){
  let mass=CM-lost
  if(cover>=0)mass-=legacy?168.60:forwardAssembly
  if(drogue>=0)mass-=90.4*LB*smooth(0,.63,drogue)
  if(mains>=0)mass-=(194.4+240.8*smooth(.36,1.49,mains))*LB
  return mass
}

// Normal and meridional radii for WGS 84. Project central gravity and
// the J2 correction onto the local geodetic frame. Account for Coriolis,
// centrifugal and rotating-basis accelerations in the same integration.
function rates(p:LocalMotion,bank:number,mass:number,dragArea:number){
  const {n,e,u,h,lat}=p
  const sl=Math.sin(lat),cl=Math.cos(lat)
  const scale=1-e2*sl*sl
  const N=a/Math.sqrt(scale)
  const rn=N+h,rm=N*(1-e2)/scale+h
  const x=rn*cl,z=(N*(1-e2)+h)*sl,r2=x*x+z*z
  const j=1.5*j2*a*a/r2,L=5*z*z/r2
  const g=-EARTH.mu/(r2*Math.sqrt(r2))
  const gx=g*x*(1-j*(L-1)),gz=g*z*(1-j*(L-3))
  const omega=w+e/x
  const normal=gx*cl+gz*sl+omega*omega*x*cl+n*n/rm
  const north=gz*cl-gx*sl-omega*omega*x*sl-n*u/rm
  const east=-(omega+w)*(u*cl-n*sl)
  const air=recoveryAir(h),wind=surfaceWind(h)
  const vn=n-wind.n,ve=e-wind.e
  const speed2=vn*vn+ve*ve+u*u
  const speed=Math.sqrt(speed2),vh=Math.sqrt(vn*vn+ve*ve)
  const q=.5*air.rho*speed2,mach=speed/air.sound
  const trim=trimCoefficients(mach)
  const drag=q*(area*trim.cd+dragArea)/mass
  const lift=q*area*trim.cl*(1-smooth(0,7,dragArea))/mass
  const ax=-drag/Math.max(.01,speed)
  const vert=lift*Math.cos(bank*DEG)/Math.max(.01,speed)
  const lateral=lift*Math.sin(bank*DEG)
  const width=Math.max(.0001,vh)
  const dn=vn*ax+(ve*lateral-vn*u*vert)/width
  const de=ve*ax-(vn*lateral+ve*u*vert)/width
  const du=u*ax+vh*vert
  return {lat:n/rm,lon:e/x,h:u,n:north+dn,e:east+de,u:normal+du,
    speed,vh,vn,ve,rho:air.rho,airTemp:air.t,tilt:lat-Math.atan2(z,x),mach,q,alpha:trim.alpha,load:Math.hypot(drag,lift)/G0,drag,lift,
    track:Math.hypot(n*(1-h/rm),e*(1-h/rn)),theta:Math.hypot(n,e+w*x)/Math.sqrt(r2),spin:w*x}
}
function forward(p:LocalMotion,r:LocalMotion,dt:number){
  return {lat:p.lat+r.lat*dt,lon:p.lon+r.lon*dt,h:p.h+r.h*dt,n:p.n+r.n*dt,e:p.e+r.e*dt,u:p.u+r.u*dt}
}
export function motionStep(p:LocalMotion,dt:number,bank:number,mass:number,dragArea:number){
  const mid=forward(p,rates(p,bank,mass,dragArea),dt*.5)
  const r=rates(mid,bank,mass,dragArea)
  Object.assign(p,forward(p,r,dt))
  p.lon=angle(p.lon)
  return r
}
