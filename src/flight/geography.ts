import {EARTH,PAD_LAT,ROT} from './dynamics.ts'
import {DEG,angle,smooth,mix,clamp} from './math.ts'
import {TLI,TLI_END} from './saturn.ts'
import {between,type State} from './state.ts'
import { GET } from './transfer.ts'
import {sunAt,magnitude,plus,velocity} from './ephemeris.ts'
import {greenwich,earthFix,cutoff as orientation,separationArc} from './transferFrame.ts'
import {solarFraction} from './solar.ts'

type Fix={time:number,arc:number,lat:number,lon:number,hdg:number}
export type Track={lat:number,lon:number,hdg:number}
const fix=(time:number,arc:number,lat:number,lon:number,hdg:number):Fix=>({time,arc:arc*DEG,lat:lat*DEG,lon:lon*DEG,hdg:hdg*DEG})
// The dynamics integrate radius, downrange inertial angle and speeds in
// a plane. Restore the plane orientation from measured geodetic fixes.
// Rounded nominal arc is from the assisted flight. Manual angular errors
// remain visible. Source AS-506 tables 4-4/5, mission report 7-II and 7-VII.
const launch=fix(0,0,PAD_LAT/DEG,-80.604,72.058)
const insertion=fix(709.3,26.8129,32.672,-52.694,88.848)
const ignition=fix(TLI,648.5379,-5.03,172.55,57.75)
const cutoff={...orientation,time:TLI_END}
const separation=fix(GET.csm,separationArc,31.16,-88.76,95.10)
const correction=fix(GET.inboundFix,-169.35935,-13.16,-37.79,129.30)
const jettison=fix(GET.sm,-73.29634,-35.09,122.54,69.27)
const interfaceFix=fix(GET.entry,-15.15712,-3.19,171.96,50.18)
const splash=fix(GET.splash,10.0433,13.30,-169.15,51.3)

function advance(f:Fix,t:number,arc:number):Track{
  const a=arc-f.arc
  const s=Math.sin(f.lat),c=Math.cos(f.lat)
  const vertical=s*Math.cos(a)+c*Math.sin(a)*Math.cos(f.hdg)
  const north=c*Math.cos(a)*Math.cos(f.hdg)-s*Math.sin(a)
  const east=c*Math.sin(f.hdg)
  const lon=f.lon+Math.atan2(Math.sin(f.hdg)*Math.sin(a),c*Math.cos(a)-s*Math.cos(f.hdg)*Math.sin(a))
  return {lat:Math.asin(clamp(vertical,-1,1)),lon:angle(lon-(t-f.time)*EARTH.omega),hdg:Math.atan2(east,north)}
}
function blend(a:Track,b:Track,k:number):Track{
  return {lat:mix(a.lat,b.lat,k),lon:angle(a.lon+angle(b.lon-a.lon)*k),hdg:a.hdg+angle(b.hdg-a.hdg)*k}
}
const segment=(t:number,a:number,f0:Fix,f1:Fix)=>blend(advance(f0,t,a),advance(f1,t,a),smooth(f0.time,f1.time,t))
export function groundTrack(s:Pick<State,'phase'|'time'|'orbit'>&Partial<Pick<State,'heat'|'path'>>):Track{
  if(s.path)return earthFix(s.path,s.time)
  const t=Math.max(s.time,0),a=s.orbit.theta
  if(between(s.phase,'inward','complete')){
    if(s.heat?.nav&&between(s.phase,'entry','complete')){
      const {lat,lon}=s.heat.nav
      return {lat,lon,hdg:s.heat.track}
    }
    if(between(s.phase,'splash','complete'))return splash
    if(t<GET.sm)return segment(t,a,correction,jettison)
    if(t<GET.entry)return segment(t,a,jettison,interfaceFix)
    return segment(t,a,interfaceFix,splash)
  }
  if(t<709.3){
    // The one-dimensional launch arc contains the projected velocity of
    // the rotating pad. Remove it before projecting into the local map,
    // or a vehicle climbing vertically would drift north at 125 m/s.
    const pad=advance(launch,0,a-ROT*Math.max(0,t-.3))
    return blend(pad,segment(t,a,launch,insertion),smooth(120,560,t))
  }
  if(t<TLI)return segment(t,a,insertion,ignition)
  if(t<TLI_END)return segment(t,a,ignition,cutoff)
  // Compatibility for callers holding only the projected downrange arc.
  return segment(t,a,{...cutoff,arc:0},separation)
}
export function coordinates(q:Pick<Track,"lat"|"lon">) {
  return (Math.abs(q.lat)/DEG).toFixed(1)+'°'+(q.lat<0?'S':'N')+' '+(Math.abs(q.lon)/DEG).toFixed(1)+'°'+(q.lon<0?'W':'E')
}
// JPL DE441, equinox at the launch epoch. Use the same Greenwich
// rotation as the transfer solution. Account for the short interval
// from crew ingress to the first tabulated state using the velocity.
export function subsolar(time:number){
  const p=sunAt(time)
  const {x,y,z}=time< -5520?plus(p,velocity(p),Math.max(-3780,time+5520)):p
  return {lon:angle(Math.atan2(y,x)-greenwich(time)),lat:Math.atan2(z,Math.hypot(x,y)),distance:magnitude({x,y,z})}
}
// Orthonormal basis of Earth-centred Earth-fixed axes, expressed in the
// moving flight frame (+X downrange, +Y local vertical, +Z cross-track).
export function earthAxes(track:Track){
  const {lat,lon,hdg}=track
  const a=Math.sin(lat),b=Math.cos(lat),c=Math.cos(lon),d=Math.sin(lon),u=Math.sin(hdg),v=Math.cos(hdg)
  return [
    -d*u-a*c*v,b*c,-d*v+a*c*u,
     c*u-a*d*v,b*d, c*v+a*d*u,
     b*v,a,-b*u
  ]
}
export function illumination(altitude:number,solarY:number,radius?:number){
  const cap=EARTH.radius/Math.max(EARTH.radius,EARTH.radius+altitude)
  return solarFraction(cap,-solarY,radius)
}
export function sunlight(basis:number[],time:number,q=subsolar(time)){
  const a=Math.cos(q.lon)*Math.cos(q.lat),b=Math.sin(q.lon)*Math.cos(q.lat),c=Math.sin(q.lat)
  return [0,1,2].map(i=>basis[i]*a+basis[3+i]*b+basis[6+i]*c)
}
