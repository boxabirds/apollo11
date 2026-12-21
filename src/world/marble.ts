import {Quaternion} from 'three'
import {M,V,type Frame} from '../gpu/geometry.ts'
import {DEG} from '../flight/math.ts'
import {EARTH} from '../flight/dynamics.ts'
import {subsolar} from '../flight/geography.ts'
import {earthPhotoAt} from '../flight/journey.ts'
import type {State} from '../flight/state.ts'
import {earthPhotos,type EarthPhoto} from '../data/earthPhotos.ts'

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
function calibration(p:typeof earthPhotos[EarthPhoto]){
  const size=p.crop[2]
  const q=attitude(p.lat*DEG,p.lon*DEG,p.roll*DEG).invert()
  return [p.x/size,p.y/size,p.r/size,equator/p.distance,...q.toArray()]
}
const reference={11:calibration(earthPhotos[11]),17:calibration(earthPhotos[17])}

// Above the atmosphere, use one spare column. The Moon's orientation,
// the position of Earth and its rotation still come from the current frame.
export const transferPacket=200
export const transferTag=-5337

export function lightDeparture(f:Frame,s:State){
  const u=f.params
  if(u[transferPacket]===transferTag)u.fill(0,transferPacket,transferPacket+4)
  if(s.phase!=='outward'&&s.phase!=='inward')return
  // Close to the Moon, terrain owns the exposure. Keep the same Earth
  // behind the mesh right up to insertion, even from the side window.
  if(f.mode===2){
    if(s.phase!=='outward')return
  }else{
    if(f.mode!==1&&f.mode!==7)return
    u[138]=1
  }
  if(!f.basis||!(f.earthSize>0)||f.earthSize>=.50)return
  // The ellipsoid has the same centre even after the camera leaves
  // Columbia. Its apparent scale must follow the observer, not a scan.
  u[transferPacket]=transferTag
  u[transferPacket+1]=s.phase==='outward'?11:0
  u[transferPacket+2]=equator*f.earthSize/EARTH.radius
}

export type MarbleLens={rotation:Quaternion,zoom:number,x:number,y:number}
export const initialLens=():MarbleLens=>({rotation:new Quaternion(),zoom:1,x:0,y:0})
export function drawMarble(f:Frame,aspect:number,id:EarthPhoto,lens?:MarbleLens){
  const {lat,lon,roll,distance}=earthPhotos[id]
  const q=attitude(lat*DEG,lon*DEG,roll*DEG)
  if(lens)q.multiply(lens.rotation)
  const sun=id===11?subsolar(earthPhotoAt):{lat:-22.6*DEG,lon:18*DEG}
  const fill=.322*(lens?.zoom??1)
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
