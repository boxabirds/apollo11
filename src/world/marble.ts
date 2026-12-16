import {Quaternion} from 'three'
import {M,V,type Frame} from '../gpu/geometry.ts'
import {DEG,angle,mix,smoother} from '../flight/math.ts'
import {greenwich} from '../flight/transferFrame.ts'
import {magnitude} from '../flight/ephemeris.ts'
import {subsolar} from '../flight/geography.ts'
import {earthPhotoAt} from '../flight/journey.ts'
import type {State} from '../flight/state.ts'
import {earthPhotos,type EarthPhoto} from '../data/earthPhotos.ts'

const equator=6378137
const identity=[1,0,0,0,1,0,0,0,1]
const radial=(lat:number,lon:number)=>V(Math.cos(lat)*Math.cos(lon),Math.cos(lat)*Math.sin(lon),Math.sin(lat))

// Camera +X right, +Y up, +Z towards the observer. Earth-fixed axes
// avoid a second sidereal rotation when looking through the live lens.
function attitude(lat:number,lon:number,roll:number){
  const z=radial(lat,lon),east=V(-Math.sin(lon),Math.cos(lon),0)
  const north=z.clone().cross(east)
  const x=east.clone().multiplyScalar(Math.cos(roll)).addScaledVector(north,Math.sin(roll))
  return new Quaternion().setFromRotationMatrix(M().makeBasis(x,z.clone().cross(x),z))
}
function calibration(id:EarthPhoto){
  const p=earthPhotos[id],size=p.crop[2]
  const q=attitude(p.lat*DEG,p.lon*DEG,p.roll*DEG).invert()
  return [p.x/size,p.y/size,p.r/size,equator/p.distance,...q.toArray()]
}
const reference={11:calibration(11),17:calibration(17)}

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
