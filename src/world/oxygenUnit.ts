import {Quaternion,type Matrix4,type Vector3} from 'three'
import {M,V,X,Y,Z,type Frame} from '../gpu/geometry.ts'
import {clamp} from '../flight/math.ts'
import {body as B} from '../flight/locomotion.ts'
import {handleRadius,hoseLength,hoseRadius,sockets} from '../data/oxygenUnit.ts'
import {ports} from '../data/umbilicals.ts'
import type {Pose,Skeleton} from './body.ts'

// The portable oxygen unit hangs from the fingers. It has no path of its own:
// its handle is wherever the closed glove is, and gravity turns the case.
const gripAt=V(0,-.103,.045) // middle of the closed fingers in models/flightWear.mjs
const hang=V(.32,.795,.03)   // palm beside the thigh with the arm almost straight
const swing=.045,sway=.05    // m and rad, a heavy case follows the arm a little
/** Centre of the bar held by one hand. */
export const gripPoint=(glove:Matrix4)=>gripAt.clone().applyMatrix4(glove)
export const heldAt=(rig:Skeleton,k:number)=>gripPoint(rig.limbs.find(v=>v.k===k)!.glove)

/** Arm of a man walking with the unit at his side. `k` is 1 for the left hand. */
export function carryPose(base:Matrix4,pose:Pose,k:number,at?:Vector3,weight=1):Pose{
  const stride=pose.move?Math.sin(pose.step)*k*swing*Math.min(1,pose.move):0
  const goal=at??V(k*hang.x,hang.y,hang.z+stride).applyMatrix4(base)
  const axis=V(0,0,1).transformDirection(base)
  return k>0?{...pose,left:goal,leftAxis:axis,reachLeft:weight,radiusLeft:handleRadius}:
    {...pose,right:goal,rightAxis:axis,reachRight:weight,radiusRight:handleRadius}
}
/** The case below the bar, upright, facing the way its bearer walks. */
export function unitFrame(at:Vector3,base:Matrix4,pose?:Pose){
  const m=base.elements,heading=Math.atan2(m[8],m[10])
  const rock=pose?.move?sway*Math.sin(pose.step+.6)*Math.min(1,pose.move):0
  return M(at.x,at.y,at.z).multiply(Y(heading)).multiply(X(rock)).multiply(Z(.3*rock))
}

type Capsule={a:Vector3,b:Vector3,r:number}
const links=22
const thigh=.128,shin=.108,trunk=.2 // outer garment, m
function capsules(rig:Skeleton):Capsule[]{
  const list=rig.limbs.flatMap(({leg,hip,ankle})=>{
    const knee=V(0,-B.thigh,0).applyMatrix4(leg.upper)
    return [{a:hip,b:knee,r:thigh+hoseRadius},{a:knee,b:ankle,r:shin+hoseRadius}]
  })
  return [...list,{a:V(0,.02,-.02).applyMatrix4(rig.chest),b:V(0,.3,-.02).applyMatrix4(rig.chest),r:trunk}]
}
// Push a point out of a limb, towards the front if it is buried deep.
function clear(p:Vector3,ahead:Vector3,list:Capsule[]){
  for(const {a,b,r} of list){
    const u=b.clone().sub(a),t=clamp(p.clone().sub(a).dot(u)/u.lengthSq())
    const d=p.clone().sub(a).addScaledVector(u,-t),n=d.length()
    if(n<r)p.addScaledVector(d.addScaledVector(ahead,.6*r).normalize(),r-n)
  }
}
/** A slack hose from a chest fitting to a socket on the unit. It hangs under its
 * own weight, in front of the legs, and is worked out afresh for every pose. */
export function hosePath(from:Vector3,to:Vector3,ahead:Vector3,out:Vector3,length:number,solids:Capsule[],floor:number){
  const curve=(sag:number)=>Array.from({length:links+1},(_,i)=>{
    const t=i/links,u=Math.sin(Math.PI*t)
    return from.clone().lerp(to,t).addScaledVector(ahead,.12*u*(1-t)).addScaledVector(out,.13*u*t)
      .add(V(0,-sag*(1-(2*t-1)**4),0))
  })
  const reach=(points:Vector3[])=>points.reduce((sum,p,i)=>i?sum+p.distanceTo(points[i-1]):0,0)
  let low=0,high=length
  for(let i=0;i<18;i++){
    const mid=(low+high)/2
    if(reach(curve(mid))<length)low=mid;else high=mid
  }
  const path=curve(low)
  for(let pass=0;pass<6;pass++)for(let i=1;i<links;i++){
    if(pass)path[i].lerp(path[i-1].clone().add(path[i+1]).multiplyScalar(.5),.35)
    if(i>1)clear(path[i],ahead,solids)
    path[i].y=Math.max(path[i].y,floor+hoseRadius)
  }
  return path
}
const up=V(0,1,0)
export function drawHose(f:Frame,path:Vector3[],radius=hoseRadius){
  for(let i=1;i<path.length;i++){
    const d=path[i].clone().sub(path[i-1]),l=d.length()
    if(l<1e-6)continue
    const turn=new Quaternion().setFromUnitVectors(up,d.divideScalar(l))
    f.draw('hoseLink',M().makeRotationFromQuaternion(turn).setPosition(path[i].clone().add(path[i-1]).multiplyScalar(.5)).scale(V(radius,l,radius)))
  }
  for(const p of path)f.draw('hoseJoint',M(p.x,p.y,p.z).scale(V(radius,radius,radius)))
}
/** A slack line from a fitting on a seated man's chest to a fixed point in the cabin. */
export function chestLine(rig:Skeleton,port:readonly number[],anchor:Vector3,slack:number,floor:number){
  const [x,y,z]=port,ahead=V(0,0,1).transformDirection(rig.chest)
  const from=V(x,y,z+.045).applyMatrix4(rig.chest)
  return hosePath(from,anchor,ahead,ahead,from.distanceTo(anchor)*slack,capsules(rig),floor)
}
/** Both hoses leave the two fittings on the wearer's right, as photographed. */
export function suitHosePaths(rig:Skeleton,unit:Matrix4,floor:number){
  const solids=capsules(rig),ahead=V(0,0,1).transformDirection(rig.chest),socket=V(0,0,1).transformDirection(unit)
  ahead.y=0;ahead.normalize()
  return [ports.emergency,ports.purge].map(([x,y,z],i)=>{
    const [u,v,w]=sockets[i]
    return hosePath(V(x,y,z+.045).applyMatrix4(rig.chest),V(u,v,w).applyMatrix4(unit),ahead,socket,hoseLength*(1-.07*i),solids,floor)
  })
}
export function drawOxygen(f:Frame,unit:Matrix4,rig:Skeleton,floor:number){
  f.draw('airUnit',unit)
  for(const path of suitHosePaths(rig,unit,floor))drawHose(f,path)
}
