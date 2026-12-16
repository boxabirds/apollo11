import {EARTH,MOON,type Orbit} from './dynamics.ts'
import {DEG,angle} from './math.ts'
import {EI,e2,primeVertical,positionAt} from './earthFigure.ts'
import {TLI_END} from './saturn.ts'
import {GET,moonAt,toOrbit,relative,type VectorState} from './transfer.ts'
import {dot,plus,times,unit,cross,vector,velocity,lunarAxes,components,resolve,type XYZ} from './ephemeris.ts'

// Mean equator and equinox at Apollo 11 launch. The Greenwich angle at
// July 16, 1969 13:32 UT uses USNO's GMST formula, with UT1 ≈ UTC.
export const greenwich=(time:number)=>137.21108419876*DEG+EARTH.omega*time
// Fitted plane orientation where the launch solver hands off to ECI.
// Radius, speed, flight path and any accumulated downrange error always
// come from the pilot's actual flight.
export const cutoff={arc:676.887661279*DEG,lat:9.547428661*DEG,lon:-165.558590719*DEG,hdg:59.944691648*DEG}
export const separationArc=79.92469
export const arrival={lon:-169.58009283*DEG,lat:-1.56989149*DEG,h:86.701162*1852}
export const arrivalArc=-167.996529*DEG

function frame(lon:number,lat:number,hdg:number){
  const up=vector(lon,lat)
  const east=vector(lon+Math.PI/2,0)
  const north=cross(up,east)
  const ahead=plus(times(east,Math.sin(hdg)),north,Math.cos(hdg))
  return {up,ahead}
}
function projected(o:Orbit,up:XYZ,ahead:XYZ,offset:number):VectorState{
  const c=Math.cos(offset),s=Math.sin(offset)
  const r=plus(times(up,c),ahead,s)
  const f=plus(times(ahead,c),up,-s)
  const v=plus(times(r,o.u),f,o.v)
  return {...times(r,o.r),vx:v.x,vy:v.y,vz:v.z}
}
function launchBasis(h:number){
  return frame(cutoff.lon+greenwich(TLI_END),positionAt(cutoff.lat,h).latitude,cutoff.hdg)
}
const launch=launchBasis(321860.59)
export function outwardVector(o:Orbit){
  const h=o.r-EARTH.radius
  const {up,ahead}=launchBasis(h)
  return projected({...o,r:positionAt(cutoff.lat,h).r},up,ahead,o.theta-cutoff.arc)
}

export function earthFix(p:VectorState,t:number){
  const a=Math.atan2(p.y,p.x),d=Math.hypot(p.x,p.y)
  let lat=Math.atan2(p.z,d)
  for(let i=0;i<4;i++)lat=Math.atan2(p.z+e2*primeVertical(lat)*Math.sin(lat),d)
  const h=d*Math.cos(lat)+p.z*Math.sin(lat)-primeVertical(lat)*(1-e2*Math.sin(lat)**2)
  const east=vector(a+Math.PI/2,0),north=cross(unit(p),east),v=velocity(p)
  return {lat,lon:angle(a-greenwich(t)),hdg:Math.atan2(dot(v,east),dot(v,north)),h}
}
export function transferOrbit(p:VectorState,t:number):Orbit{
  const o=toOrbit(p)
  // Pilot altimeter and Earth camera use geodetic height. The force law
  // always sees the full vector measured from the centre of mass.
  o.r=EARTH.radius+earthFix(p,t).h
  if(t<=GET.loi)o.theta=Math.atan2(dot(p,launch.ahead),dot(p,launch.up))
  return o
}

export function lunarFix(p:VectorState,t:number){
  const q=components(relative(p,moonAt(t)),lunarAxes(t))
  return {lon:Math.atan2(q.y,q.x),lat:Math.atan2(q.z,Math.hypot(q.x,q.y))}
}
export function arrivalOrbit(p:VectorState,t:number){
  const o=toOrbit(relative(p,moonAt(t)),-1)
  o.theta=arrivalArc-angle(lunarFix(p,t).lon-arrival.lon)-MOON.omega*(t-GET.loi)
  return o
}
const site=resolve(vector(arrival.lon,arrival.lat),lunarAxes(GET.loi))
export const lunarTarget=plus(moonAt(GET.loi),site,MOON.radius+arrival.h)

// Fit within the reported entry location's 0.01° rounding cell. The
// correction solver targets the three spatial coordinates at the stated
// epoch. Arrival speed, heading and flight path are independent checks.
export const interfacePoint={lat:-3.1922533977*DEG,lon:171.9636453856*DEG}
const entry=positionAt(interfacePoint.lat,EI)
export const earthTarget=times(vector(interfacePoint.lon+greenwich(GET.entry),entry.latitude),entry.r)

export function returnVector(o:Orbit,t:number){
  const local=frame(154.005372659*DEG,.5000470471*DEG,-84.390194851*DEG)
  const axes=lunarAxes(t)
  const p=projected(o,resolve(local.up,axes),resolve(local.ahead,axes),0)
  return relative(p,moonAt(t),1)
}

