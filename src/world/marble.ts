import {Quaternion} from 'three'
import {M,V,type Frame} from '../gpu/geometry.ts'
import {DEG,angle,mix,smoother} from '../flight/math.ts'
import {EARTH} from '../flight/dynamics.ts'
import {greenwich} from '../flight/transferFrame.ts'
import {magnitude} from '../flight/ephemeris.ts'
import {subsolar} from '../flight/geography.ts'
import {earthPhotoAt} from '../flight/journey.ts'
import type {State} from '../flight/state.ts'
import {earthPhotos,type EarthPhoto} from '../data/earthPhotos.ts'
import {departurePhoto,departureGeometry} from '../data/departurePhoto.ts'

const equator=6378137
const identity=[1,0,0,0,1,0,0,0,1]
const radial=(lat:number,lon:number)=>V(Math.cos(lat)*Math.cos(lon),Math.cos(lat)*Math.sin(lon),Math.sin(lat))

// Camera +X right, +Y up, +Z towards the observer. Earth-fixed axes
// avoid a second sidereal rotation when looking through the live lens.
export function attitude(lat:number,lon:number,roll:number){
  const z=radial(lat,lon),east=V(-Math.sin(lon),Math.cos(lon),0)
  const north=z.clone().cross(east)
  const x=east.clone().multiplyScalar(Math.cos(roll)).addScaledVector(north,Math.sin(roll))
  return new Quaternion().setFromRotationMatrix(M().makeBasis(x,z.clone().cross(x),z))
}
function calibration(p:typeof earthPhotos[EarthPhoto]|typeof departurePhoto){
  const size=p.crop[2]
  const q=attitude(p.lat*DEG,p.lon*DEG,p.roll*DEG).invert()
  return [p.x/size,p.y/size,p.r/size,equator/p.distance,...q.toArray()]
}
const reference={11:calibration(earthPhotos[11]),17:calibration(earthPhotos[17]),37:calibration(departurePhoto)}

// Columns 10–13 are spare above the atmosphere. Leave the Earth basis,
// apparent position and lunar orientation untouched for every observer.
export const transferPacket=200
export const transferTag=-5337
const plate=(id:11|37,time:number)=>{
  const p=id===11?earthPhotos[11]:departurePhoto
  const sun=subsolar(time)
  return {id,time,axis:radial(p.lat*DEG,p.lon*DEG),sun:radial(sun.lat,sun.lon)}
}
const plates=[plate(37,departureGeometry.get),plate(11,earthPhotoAt)]

export function lightDeparture(f:Frame,s:State){
  const b=f.basis,u=f.params
  if(u[transferPacket]===transferTag)u.fill(0,transferPacket,216)
  if(s.phase!=='outward'&&s.phase!=='inward')return
  u[138]=1 // short exposure for sunlight
  if((f.mode!==1&&f.mode!==7)||!b||!(f.earthSize>0)||f.earthSize>=.50)return
  const local=(v:typeof f.sun)=>V(
    v.x*b[0]+v.y*b[1]+v.z*b[2],v.x*b[3]+v.y*b[4]+v.z*b[5],v.x*b[6]+v.y*b[7]+v.z*b[8])
  const observer=local(f.earth).negate(),sun=local(f.sun)
  // A detached director can move away from the flight position. In that
  // case the apparent size supplied by the new observer sets the distance.
  const range=EARTH.radius/f.earthSize
  const path=s.path?magnitude(s.path):0
  const distance=Math.abs(path-range)<9e3?path:range
  u[transferPacket]=transferTag
  u[201]=0;u[202]=equator/distance;u[203]=0;u[215]=0
  if(s.phase!=='outward')return
  for(const p of plates){
    // Sun and sightline must both match. The support cones of the two
    // plates are disjoint, so a point is never projected from both films.
    // Do not let the same cloud system return on the next rotation.
    const exposure=1-smoother(3*3600,5*3600,Math.abs(s.time-p.time))
    const weight=exposure*smoother(.57,.986,observer.dot(p.axis))*smoother(.72,.987,sun.dot(p.sun))
    if(weight<=0)continue
    u[201]=p.id;u[203]=weight
    u.set(reference[p.id],204)
    p.sun.toArray(u,212)
    break
  }
}

export type MarbleLens={rotation:Quaternion,zoom:number,x:number,y:number}
export const initialLens=():MarbleLens=>({rotation:new Quaternion(),zoom:1,x:0,y:0})
export function drawMarble(f:Frame,aspect:number,id:EarthPhoto,lens?:MarbleLens,pass?:{s:State,u:number}){
  const photo=earthPhotos[id],path=pass?.s.path
  const time=pass?.s.time??earthPhotoAt
  const distance=path?magnitude(path):photo.distance
  const lat=path?Math.asin(path.z/distance):photo.lat*DEG
  const lon=path?angle(Math.atan2(path.y,path.x)-greenwich(time)):photo.lon*DEG
  const q=attitude(lat,lon,photo.roll*DEG)
  if(lens)q.multiply(lens.rotation)
  const sun=id===11?subsolar(time):{lat:-22.6*DEG,lon:18*DEG}
  const fill=(pass?mix(.359,.267,smoother(-.25,1.14,pass.u)):.322)*(lens?.zoom??1)
  f.reset()
  f.mode=9;f.menu=false;f.air=0;f.light=1
  f.earth.set(0,0,-1).applyQuaternion(q)
  f.earthSize=equator/distance;f.altitude=distance-equator
  f.moonSize=0;f.basis=identity
  f.sun.copy(radial(sun.lat,sun.lon))
  f.params.set(reference[id],120)
  f.params[136]=id
  const c=f.cam
  const tan=Math.tan(Math.asin(f.earthSize))/(fill*Math.min(1,aspect))
  c.fov=2*Math.atan(tan)/DEG
  c.eye.set(0,0,0)
  c.vertical.set(0,1,0).applyQuaternion(q)
  c.target.set(-2*(lens?.x??0)*tan*aspect,2*(lens?.y??0)*tan,-1).applyQuaternion(q)
  c.build(aspect)
}
