import {lunarCoast,localDatum} from './lunarGravity.ts'
import {MOON,coast,type Orbit,elements} from './dynamics.ts'
import {DEG,TAU,angle,smooth,mix,clamp} from './math.ts'
import {between,type State} from './state.ts'
import {GET} from './transfer.ts'
import {arrivalArc,lunarFix} from './transferFrame.ts'
import {SITE,compass,fromCompass} from './terrain.ts'
import {skyPositions} from './ephemeris.ts'
export {skyPositions}

type Selenographic={lon:number,lat:number}
type Fix=Selenographic & { time:number,theta:number }
const fix=(time:number,theta:number,lon:number,lat:number):Fix=>({time,theta:theta*DEG,lon:lon*DEG,lat:lat*DEG})
export const PDI_RANGE=486694.59619885
// Accumulated inertial phase at the nominal PDI. On the surface the
// stack turns east with the Moon, including the long wait between the EVA
// and liftoff. West is positive in the flight integrator.
const pdiPhase=4648.3162795611*DEG
// Ignition is due east of the site. Positions are kept in the site frame.
export const pdiStart=()=>({...fromCompass(-PDI_RANGE,0),yaw:0,siteFrame:1})
export const siteAngle=(t:number,x=0)=>pdiPhase+(PDI_RANGE+x)/localDatum-MOON.omega*(t-GET.pdi)
export const liftoffPhase=siteAngle(GET.liftoff)
export const dockingPhase=liftoffPhase+672.945456*DEG
// Postflight report 7-II, latitudes and east longitudes. The second column
// is the accumulated angle of our nominal planar integration, modulo 360.
// Preserve actual angular motion, including errors from hand flying, as
// the orbital plane is slowly corrected between the observations.
const arrival=[
  fix(GET.loi,arrivalArc/DEG,-169.58,-1.57),
  fix(273347.93,-144.742522731,167.13,.16),
  fix(GET.loi2,209.891080008,170.09,-.02),
  fix(GET.undock,252.620078587,116.21,1.11),
  fix(GET.doi,148.39353052,-140.20,-1.12),
  fix(GET.pdi,328.316279561,39.39,1.02),
]
// Body rotation and the integrated ascent angle set the insertion
// longitude. Table 7-II gives 12.99° E, 0.42° farther west. Align that
// part of the common LM/CSM map frame on the long coast to CSI instead
// of distorting the speed under Eagle while the engine is burning.
const insertion=448155.68
const insertionArc=9.997195
const insertionLon=SITE.lon-insertionArc-MOON.omega*(insertion-GET.liftoff)/DEG
const departure=[
  fix(GET.liftoff,liftoffPhase/DEG,SITE.lon,SITE.lat),
  fix(insertion,liftoffPhase/DEG+insertionArc,insertionLon,.73),
  fix(GET.csi,liftoffPhase/DEG+169.582960,-147.12,-.98),
  fix(GET.tpi,liftoffPhase/DEG+491.352075,-110.28,-1.17),
  fix(GET.dock,dockingPhase/DEG,67.31,1.18),
  fix(GET.discard,dockingPhase/DEG+23.322555,41.85,1.1),
  fix(GET.tei,dockingPhase/DEG+1336.306255,164.02,-.16),
  fix(487573.7,dockingPhase/DEG+1346.222195,154.00537,.50005)
]
function fromFix(f:Fix,t:number,a:number){
  const d=a-f.theta
  const lon=angle(f.lon-d-MOON.omega*(t-f.time))
  const lat=f.lat*Math.cos(d)-1.2*DEG*Math.cos(f.lon+10*DEG)*Math.sin(d)
  return {lon,lat}
}
function orbital(t:number,a:number) {
  const points=t>=GET.liftoff?departure:arrival
  let i=1
  while(i<points.length-1 && points[i].time<t)i++
  const u=points[i-1],v=points[i],k=smooth(u.time,v.time,t)
  const p=fromFix(u,t,a),q=fromFix(v,t,a)
  return {lon:angle(p.lon+k*angle(q.lon-p.lon)),lat:mix(p.lat,q.lat,k)}
}
export function lunarTrack(s:Pick<State,'phase'|'time'|'orbit'|'descent'>&Partial<Pick<State,'path'>>):Selenographic{
  if(s.path&&(s.phase==='outward'||s.phase==='inward'))return lunarFix(s.path,s.time)
  if(between(s.phase,'pdi','return')){
    const at=compass(s.descent.x,s.descent.z)
    const x=s.phase==='pdi'?-PDI_RANGE:at.west
    const u=clamp(-x/PDI_RANGE)
    // The landing zone uses actual metre offsets. Match both ends of
    // the braking arc without distorting local scale on final approach.
    const a=SITE.lon*DEG, b=arrival.at(-1)!
    const lon=a-x/MOON.radius+(b.lon-a-PDI_RANGE/MOON.radius)*smooth(.02,1,u)
    const lat=SITE.lat*DEG+(s.phase==='pdi'?0:at.north)/MOON.radius+(b.lat-SITE.lat*DEG)*smooth(.01,1,u)
    return {lon,lat}
  }
  const q=orbital(s.time,s.orbit.theta)
  if(s.phase==='rise'&&s.descent.launchTheta){
    // Keep the ascent stage attached to the actual touchdown position until
    // it lifts clear. Blend the nominal cross-track correction over flight.
    const dt=s.time-GET.liftoff
    const at=compass(s.descent.x,s.descent.z)
    const lon=SITE.lon*DEG-at.west/MOON.radius-(s.orbit.theta-s.descent.launchTheta)-MOON.omega*dt
    const lat=SITE.lat*DEG+at.north/MOON.radius
    const k=smooth(14,420,dt)
    return {lon:lon+k*angle(q.lon-lon),lat:mix(lat,q.lat,k)}
  }
  return q
}

// West, up, north components in the current local tangent frame.
export function lunarDirection(here:Selenographic,there:Selenographic):[number,number,number]{
  const a=there.lon-here.lon
  const u=Math.cos(a)*Math.cos(there.lat),v=Math.sin(there.lat)
  const s=Math.sin(here.lat),c=Math.cos(here.lat)
  return [-Math.sin(a)*Math.cos(there.lat),c*u+s*v,c*v-s*u]
}
// Blend the orbital display datum to the guidance datum over the same
// height interval used by the surface renderer. Radius stays physical.
export function lunarHeight(s:Pick<State,'phase'|'orbit'>){
  const r=s.orbit.r
  if(s.phase==='low')return r-mix(localDatum,MOON.radius,smooth(20e3,85e3,r-localDatum))
  return r-(between(s.phase,'pdi','final')?localDatum:MOON.radius)
}
export function horizon(r:number){
  const cap=MOON.radius/Math.max(MOON.radius,r)
  return -Math.sqrt(1-cap*cap)
}
function sightLine(y:number,r:number,distance:number){
  // Shift the origin from the Moon's centre to the actual spacecraft.
  const ratio=r/distance
  return (y-ratio)/Math.sqrt(1+ratio*ratio-2*y*ratio)-horizon(r)
}
export function earthVisible(s:State){
  const sky=skyPositions(s.time)
  const y=lunarDirection(lunarTrack(s),sky.earth)[1]
  return sightLine(y,MOON.radius+lunarHeight(s),sky.distance)>0
}
const landmarks=[
  {lon:151.5,label:'Farside highlands'},
  {lon:62,label:'Sea of Fertility'},
  {lon:39.6,label:'Sea of Tranquility'},
  {lon:25,label:'Landing site'}
]
// Find the next westbound overflight in the current coast only. Driving
// the regular mission step also advances the fuel cells and flight clock.
export function lunarViews(s:State){
  if(s.phase!=='orbit'&&s.phase!=='low'&&s.phase!=='rendezvous')return []
  const {time,orbit}=s
  const start=orbital(time,orbit.theta)
  const limit=Math.min(s.target-time-20,elements(MOON,orbit).period)
  if(limit<=2)return []
  function track(dt:number){
    const o:Orbit={...orbit}
    if(s.phase==='rendezvous')coast(o,MOON,dt)
    else lunarCoast(o,s.time,s.time+dt,72)
    const q=orbital(time+dt,o.theta)
    const arc=o.theta-orbit.theta
    return arc+angle(start.lon-q.lon-arc)
  }
  const range=track(limit)
  const list:{time:number,label:string}[]=[]
  for(const p of landmarks){
    const arc=(start.lon-p.lon*DEG+TAU)%TAU
    if(arc>=range||p.label==='Earthrise'&&s.phase!=='orbit')continue
    let left=0,right=limit
    for(let i=0;i<20;i++){
      const mid=(left+right)*.5
      if(track(mid)<arc)left=mid
      else right=mid
    }
    if(right>2)list.push({time:Math.round(time+right),label:p.label})
  }
  // Look for a rising Earth limb. Start the view as the centre emerges.
  const elevation=(dt:number)=>{
    const o={...orbit}
    if(s.phase==='rendezvous')coast(o,MOON,dt)
    else lunarCoast(o,s.time,s.time+dt,72)
    const sky=skyPositions(time+dt)
    const y=lunarDirection(orbital(time+dt,o.theta),sky.earth)[1]
    return sightLine(y,MOON.radius+lunarHeight({phase:s.phase,orbit:o}),sky.distance)
  }
  let previous=elevation(0)
  for(let i=1;i<=32;i++){
    let left=limit*(i-1)/32,right=limit*i/32
    const value=elevation(right)
    if(previous<0&&value>=0){
      for(let n=0;n<16;n++){
        const mid=(left+right)*.5
        if(elevation(mid)<0)left=mid
        else right=mid
      }
      if(right>2)list.push({time:Math.ceil(time+right),label:'Earthrise'})
      break
    }
    previous=value
  }
  return list.sort((a,b)=>a.time-b.time)
}
