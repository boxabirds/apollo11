import {Matrix4,Quaternion,Vector3} from 'three'
import {M,V} from '../gpu/geometry.ts'
import {clamp} from '../flight/math.ts'

/** Dimensions are half extents. Rounded sections run along local Y.
 * For a capsule, half is the distance from the origin to a cap centre. */
export type Shape=
  | {kind:'box',x:number,y:number,z:number}
  | {kind:'capsule'|'drum',half:number,radius:number}
export type Fixture={shape:Shape,at:Matrix4}
export type Solid={shape:Shape,center:Vector3,rotation:Quaternion,reach:number}
export type Interference={point:Vector3,normal:Vector3,depth:number}
export type ContactQuery=(a:Solid,b:Solid)=>Interference|undefined

export const block=(x:number,y:number,z:number,at=M()):Fixture=>({shape:{kind:'box',x,y,z},at})
export const drum=(radius:number,half:number,at=M()):Fixture=>({shape:{kind:'drum',radius,half},at})
export const pill=(radius:number,half:number,at=M()):Fixture=>({shape:{kind:'capsule',radius,half},at})
export function tubeBetween(a:Vector3,b:Vector3,radius:number){
  const axis=b.clone().sub(a),half=axis.length()/2
  const at=M()
  if(half>1e-8)at.makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(V(0,1),axis.normalize()))
  at.setPosition(a.clone().lerp(b,.5))
  return pill(radius,half,at)
}
export function locate(f:Fixture,base?:Matrix4):Solid{
  const at=base?base.clone().multiply(f.at):f.at
  const d=f.shape
  return {shape:d,center:V().setFromMatrixPosition(at),rotation:new Quaternion().setFromRotationMatrix(at).normalize(),
    reach:d.kind==='box'?Math.hypot(d.x,d.y,d.z):d.half+d.radius}
}

const upBefore=V(),upAfter=V(),swing=new Quaternion()

/** A limb capsule has two measured endpoints and no roll measurement.
 * setFromUnitVectors(+Y,direction) alone can spin the whole surface
 * at the south pole. Transport the previous section by just the swing
 * between the two axes. Keep the full rotation of keyed fixtures.
 * Only call on a newly located solid, never on a stored fixture. */
export function transportAxis(now:Solid,prior?:Solid){
  if(!prior||now.shape.kind!==prior.shape.kind)return now
  const q=now.rotation,from=prior.rotation
  if(now.shape.kind==='capsule'){
    upBefore.set(0,1,0).applyQuaternion(from)
    upAfter.set(0,1,0).applyQuaternion(q)
    if(upBefore.dot(upAfter)<0)upAfter.negate()
    swing.setFromUnitVectors(upBefore,upAfter)
    q.multiplyQuaternions(swing,from).normalize()
  }else if(q.dot(from)<0)q.set(-q.x,-q.y,-q.z,-q.w)
  return now
}

const p=V(),scratch=new Quaternion()
/** Signed point distance and outward normal, also used by the cloth
 * contact pass. Rounded corners are Euclidean, including at the ends. */
export function proximity(x:Vector3,b:Solid,n:Vector3){
  p.copy(x).sub(b.center).applyQuaternion(scratch.copy(b.rotation).conjugate())
  const d=b.shape
  let gap:number
  if(d.kind==='box'){
    const dx=Math.abs(p.x)-d.x,dy=Math.abs(p.y)-d.y,dz=Math.abs(p.z)-d.z
    n.set(Math.max(0,dx)*Math.sign(p.x),Math.max(0,dy)*Math.sign(p.y),Math.max(0,dz)*Math.sign(p.z))
    gap=n.length()
    if(gap<1e-10){
      gap=Math.max(dx,dy,dz)
      if(gap===dx)n.x=Math.sign(p.x)||1
      else if(gap===dy)n.y=Math.sign(p.y)||1
      else n.z=Math.sign(p.z)||1
    }else n.divideScalar(gap)
  }else if(d.kind==='capsule'){
    n.copy(p);n.y-=clamp(n.y,-d.half,d.half)
    const length=n.length()
    gap=length-d.radius
    if(length<1e-10)n.set(1,0,0)
    else n.divideScalar(length)
  }else{
    const r=Math.hypot(p.x,p.z),radial=r-d.radius,end=Math.abs(p.y)-d.half
    if(r>1e-10)n.set(p.x/r,0,p.z/r)
    else n.set(1,0,0)
    if(end>0&&radial>0){
      n.multiplyScalar(radial);n.y=end*Math.sign(p.y)
      gap=n.length();n.divideScalar(gap)
    }else if(end>=radial){gap=end;n.set(0,Math.sign(p.y)||1,0)}
    else gap=radial
  }
  n.applyQuaternion(b.rotation)
  return gap
}

/** While Rapier loads, a convex segment search protects tools, including
 * contact between their ends. The box fallback tests both sets of edges. */
function along(start:Vector3,end:Vector3,r:number,b:Solid){
  const point=V(),normal=V()
  const distance=(u:number)=>proximity(point.copy(start).lerp(end,u),b,normal)-r
  let lo=0,hi=1
  for(let i=0;i<15;i++){
    const d=(hi-lo)/3
    if(distance(lo+d)<distance(hi-d))hi-=d
    else lo+=d
  }
  const u=(lo+hi)/2
  const d=Math.min(distance(0),distance(1),distance(u))
  if(d>=0)return
  if(distance(0)!==d&&distance(1)!==d)distance(u)
  return {point:point.addScaledVector(normal,-r),normal,depth:-d}
}
function oneSide(a:Solid,b:Solid){
  const d=a.shape
  if(d.kind!=='box'){
    const h=V(0,d.half).applyQuaternion(a.rotation)
    return along(a.center.clone().sub(h),a.center.clone().add(h),d.radius,b)
  }
  let hit:Interference|undefined
  for(const axis of ['x','y','z'] as const){
    for(const i of [-1,1])for(const j of [-1,1]){
      const start=V(-d.x,d.y*i,d.z*j)
      if(axis!=='x')start.x=d.x*(axis==='y'?i:j)
      start[axis]=-d[axis]
      const end=start.clone();end[axis]=d[axis]
      const test=along(start.applyQuaternion(a.rotation).add(a.center),end.applyQuaternion(a.rotation).add(a.center),0,b)
      if(test&&test.depth>(hit?.depth??0))hit=test
    }
  }
  return hit
}
export const geometricContact:ContactQuery=(a,b)=>{
  if(a.center.distanceToSquared(b.center)>(a.reach+b.reach)**2)return
  if(a.shape.kind==='capsule')return oneSide(a,b)
  if(b.shape.kind==='capsule'||b.shape.kind==='box'){
    const hit=oneSide(b,a)
    if(hit){
      hit.point.addScaledVector(hit.normal,hit.depth)
      hit.normal.negate()
      return hit
    }
    if(b.shape.kind==='capsule')return
  }
  return oneSide(a,b)
}
