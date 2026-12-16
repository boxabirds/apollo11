import {Box3,Matrix3,Matrix4,Quaternion,Vector3} from 'three'
import solid from '../data/specimen.json' with {type:'json'}
import {MOON_G} from './dynamics.ts'
import {rockMass} from './fieldwork.ts'

// The vertex frame and the mass centre differ by about 1 mm. All contact
// lever arms must be measured about the latter, including during rotation.
const center=new Vector3().fromArray(solid.center)
const support=solid.points.map(p=>new Vector3().fromArray(p))
const hull=support.map(p=>p.clone().sub(center))
const radius=Math.max(...hull.map(v=>v.length()))
export function sampleBounds(pose:Matrix4){
  const p=new Vector3(),box=new Box3()
  for(const vertex of support)box.expandByPoint(p.copy(vertex).applyMatrix4(pose))
  return box
}
const inertia=new Matrix3().fromArray(solid.inertia).multiplyScalar(rockMass)
const inverse=inertia.clone().invert()
// Largest absolute row sum bounds every eigenvalue, independently of attitude.
const maxInverse=Math.max(...[0,3,6].map(i=>inverse.elements.slice(i,i+3).reduce((s,v)=>s+Math.abs(v),0)))
const invMass=1/rockMass
export const skinOffset=.004
// The lower frame and its tensioned film contribute one vertical mode.
// Effective mass, stiffness, damping and basalt-film friction are estimates.
// The recovered sample mass and dimensions are catalogue inputs.
export const film={mass:.054,stiffness:1450,damping:54,friction:.22,patch:.007}
type State={pos:Vector3,attitude:Quaternion,compression:number}
const pose=(p:Vector3,q:Quaternion)=>new Matrix4().makeRotationFromQuaternion(q)
  .setPosition(p.clone().sub(center.clone().applyQuaternion(q)))
const worldTensor=(tensor:Matrix3,q:Quaternion)=>{
  const rotation=new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromQuaternion(q))
  return rotation.clone().multiply(tensor).multiply(rotation.transpose())
}

/** One deterministic launch from rest over the centre of the weigh bag.
 * All positions refer to the inner, unloaded film plane. Cache only
 * the contact interval so clock jumps and live flight share the solution. */
export class SpecimenDrop{
  readonly contact:number
  private states:State[]=[]
  private v=new Vector3()
  private momentum=new Vector3()
  private filmSpeed=0
  private readonly start:Vector3
  private readonly rotation:Quaternion
  constructor(source:Matrix4,readonly hz=720,private readonly material=film){
    this.start=center.clone().applyMatrix4(source)
    this.rotation=new Quaternion().setFromRotationMatrix(source)
    let low=Infinity
    for(const r of hull)low=Math.min(low,r.clone().applyQuaternion(this.rotation).y)
    this.contact=Math.sqrt(2*(this.start.y+low)/MOON_G)
    const pos=this.start.clone()
    pos.y=-low
    this.states.push({pos,attitude:this.rotation,compression:0})
    this.v.y=-MOON_G*this.contact
  }
  private step(){
    const {mass:filmMass,stiffness:spring,damping,friction,patch}=this.material
    const dt=1/this.hz,state=this.states.at(-1)!
    const pos=state.pos.clone(),q=state.attitude.clone()
    const inv=worldTensor(inverse,q)
    const omega=this.momentum.clone().applyMatrix3(inv)
    const mobility=1/(filmMass+dt*(damping+dt*spring))
    this.v.y-=MOON_G*dt
    // Positive compression moves the film down. Implicit spring and
    // damper integration keeps the light hoop stable under impact.
    let speed=(filmMass*this.filmSpeed+dt*spring*state.compression)*mobility
    const candidates=[]
    const rot=new Matrix4().makeRotationFromQuaternion(q).elements
    const clearance=pos.y+state.compression
    const reach=dt*(Math.max(0,speed-this.v.y)+radius*omega.length())+.00006
    for(const p of hull){
      const y=rot[1]*p.x+rot[5]*p.y+rot[9]*p.z
      if(y+clearance>reach)continue
      const arm=p.clone().applyQuaternion(q)
      const delta=new Vector3(-arm.z,0,arm.x)
      const eff=invMass+mobility+delta.dot(delta.clone().applyMatrix3(inv))
      candidates.push({arm,eff,gap:y+clearance,normal:0,x:0,z:0})
    }
    // Use accumulated unilateral impulses. A point can separate freely.
    // Tangential impulses share the Coulomb disk at each loaded vertex.
    const j=new Vector3(),torque=new Vector3(),velocity=new Vector3()
    const push=(arm:Vector3,x:number,y:number,z:number)=>{
      j.set(x,y,z)
      this.v.addScaledVector(j,invMass)
      torque.crossVectors(arm,j)
      this.momentum.add(torque)
      omega.add(torque.applyMatrix3(inv))
      speed-=mobility*y
    }
    const roll=new Vector3()
    for(let n=0;n<9;n++){
      let impulse=0
      for(const c of candidates){
        const r=c.arm
        const relative=this.v.y+omega.z*r.x-omega.x*r.z-speed
        const desired=-(c.gap<0?.24:1)*c.gap/dt
        const next=Math.max(0,c.normal+(desired-relative)/c.eff)
        if(!next&&!c.normal)continue
        push(r,0,next-c.normal,0)
        c.normal=next
        velocity.crossVectors(omega,r).add(this.v)
        // Use the largest possible tangential mobility as the iteration
        // denominator. This avoids an unstable step around a long lever.
        const mass=1/(invMass+maxInverse*r.lengthSq())
        let x=c.x-mass*velocity.x,z=c.z-mass*velocity.z
        const norm=Math.hypot(x,z)
        if(norm>friction*next){x*=friction*next/norm;z*=friction*next/norm}
        push(r,x-c.x,0,z-c.z)
        c.x=x;c.z=z
        impulse+=next
      }
      // A flexible substrate supports a finite patch under a curved surface.
      // Bound the dissipative rolling moment by the available normal impulse.
      const limit=patch*impulse
      if(!limit&&!roll.lengthSq())continue
      const next=omega.clone().multiplyScalar(-1/maxInverse).add(roll)
      // For uniform pressure on a disk, the mean radius is 2a/3.
      // Friction on that disk also damps twist about the vertical.
      const spin=Math.min(2*limit*friction/3,Math.max(-2*limit*friction/3,next.y))
      next.setY(0).clampLength(0,limit).setY(spin)
      torque.copy(next).sub(roll)
      this.momentum.add(torque)
      omega.add(torque.applyMatrix3(inv))
      roll.copy(next)
    }
    pos.addScaledVector(this.v,dt)
    const w=omega.length()
    if(w>0)q.premultiply(new Quaternion().setFromAxisAngle(omega.divideScalar(w),w*dt)).normalize()
    const compression=Math.max(0,state.compression-dt*speed)
    this.filmSpeed=compression?speed:0
    this.states.push({pos,attitude:q,compression})
  }
  at(t:number){
    t=Math.max(0,t)
    if(t<this.contact){
      const p=this.start.clone()
      p.y-=.5*MOON_G*t*t
      return {pose:pose(p,this.rotation),compression:0}
    }
    const k=Math.min(1.5,Math.max(0,t-this.contact))*this.hz
    const i=Math.floor(k),u=k-i
    while(this.states.length<=i+1)this.step()
    const a=this.states[i],b=this.states[i+1]
    const p=a.pos.clone().lerp(b.pos,u),q=a.attitude.clone().slerp(b.attitude,u)
    return {pose:pose(p,q),compression:a.compression+(b.compression-a.compression)*u}
  }
}

export type RockMotion=ReturnType<SpecimenDrop['at']>
