import {Matrix4,Quaternion,Vector3} from 'three'
import {MOON_G} from '../flight/dynamics.ts'
import {ground} from '../flight/terrain.ts'
import {V,M} from '../gpu/geometry.ts'

type Drop={center:Vector3,dimensions:Vector3,inertia?:Vector3,hull:Vector3[],velocity:Vector3,angular:Vector3}
const rate=180,dt=1/rate
const surfaceNormal=(x:number,z:number)=>{
  const h=.017
  return V(ground(x-h,z)-ground(x+h,z),2*h,ground(x,z-h)-ground(x,z+h)).normalize()
}
/** Free rigid object under lunar gravity. Angular momentum, inertia and
 * impulse are divided by the object's mass. Carry momentum through impacts,
 * enforce unilateral support, and limit tangential impulses by friction.
 * Store completed steps so a faster frame rate cannot add contact impulses. */
export class RigidDrop{
  private samples:Matrix4[]=[]
  private q=new Quaternion()
  private center=V()
  private velocity=V()
  private moment=V()
  private inverse=V()
  private rotation=new Quaternion()
  private inverseRotation=new Quaternion()
  private settled=0
  constructor(private start:Matrix4,private shape:Drop){
    this.center.copy(shape.center).applyMatrix4(start)
    this.velocity.copy(shape.velocity)
    this.q.setFromRotationMatrix(start)
    const {x,y,z}=shape.dimensions
    const inertia=shape.inertia??V(y*y+z*z,z*z+x*x,x*x+y*y).divideScalar(12)
    this.inverse.set(1,1,1).divide(inertia)
    this.moment.copy(shape.angular).applyQuaternion(this.q.clone().invert()).multiply(inertia).applyQuaternion(this.q)
    this.samples.push(start.clone())
  }
  get initial(){return this.shape}
  matches(frame:Matrix4){
    return this.start.elements.every((v,i)=>Math.abs(frame.elements[i]-v)<1e-7)
  }
  private inertia(v:Vector3){
    return v.applyQuaternion(this.inverseRotation).multiply(this.inverse).applyQuaternion(this.q)
  }
  private step(){
    const p=this.center,v=this.velocity,l=this.moment
    p.addScaledVector(v,dt)
    p.y-=.5*MOON_G*dt*dt;v.y-=MOON_G*dt
    const w=this.inertiaWithOrientation()
    const angular=w.length()
    if(angular>1e-9)this.q.premultiply(this.rotation.setFromAxisAngle(w.divideScalar(angular),angular*dt)).normalize()
    this.inverseRotation.copy(this.q).invert()
    let floor=0
    const contacts:{arm:Vector3,normal:Vector3}[]=[]
    for(const point of this.shape.hull){
      const arm=point.clone().sub(this.shape.center).applyQuaternion(this.q)
      const hit=arm.clone().add(p)
      const depth=ground(hit.x,hit.z)-hit.y
      if(depth<-.0002)continue
      contacts.push({arm,normal:surfaceNormal(hit.x,hit.z)})
      floor=Math.max(floor,depth)
    }
    // Projection removes the small residual of the discrete step. Only
    // approach velocity produces a reaction. No attraction on separation.
    p.y+=floor
    for(let n=0;n<5;n++)for(const {arm:r,normal} of contacts){
      const pointVelocity=this.inertia(l.clone()).cross(r).add(v)
      const inward=-pointVelocity.dot(normal)
      if(inward<=0)continue
      const response=(d:Vector3)=>1+this.inertia(V().crossVectors(r,d)).cross(r).dot(d)
      const impulse=(d:Vector3,j:number)=>{
        v.addScaledVector(d,j)
        l.addScaledVector(V().crossVectors(r,d),j)
      }
      const j=inward*(inward>.37&&n===0?1.076:1)/response(normal)
      impulse(normal,j)
      pointVelocity.copy(this.inertia(l.clone())).cross(r).add(v)
      const tangent=pointVelocity.addScaledVector(normal,-pointVelocity.dot(normal))
      const speed=tangent.length()
      if(speed>1e-9){
        tangent.divideScalar(speed)
        impulse(tangent,-Math.min(.58*j,speed/response(tangent)))
      }
    }
    this.settled=contacts.length&&v.length()<.008&&this.inertia(l.clone()).length()<.034?this.settled+1:0
    const c=this.shape.center
    this.samples.push(M().makeRotationFromQuaternion(this.q).setPosition(p).multiply(M(-c.x,-c.y,-c.z)))
  }
  private inertiaWithOrientation(){
    this.inverseRotation.copy(this.q).invert()
    return this.inertia(this.moment.clone())
  }
  at(time:number){
    const frame=Math.max(0,time)*rate,index=Math.floor(frame)
    while(this.samples.length<=index+1&&this.settled<36&&this.samples.length<=rate*9)this.step()
    const a=this.samples[Math.min(index,this.samples.length-1)]
    const b=this.samples[index+1]
    if(!b)return a.clone()
    const q=new Quaternion().setFromRotationMatrix(a)
    q.slerp(new Quaternion().setFromRotationMatrix(b),frame-index)
    const target=V().setFromMatrixPosition(a).lerp(V().setFromMatrixPosition(b),frame-index)
    return M().makeRotationFromQuaternion(q).setPosition(target)
  }
}
