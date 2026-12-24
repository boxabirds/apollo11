import {Matrix4,Quaternion,Vector3} from 'three'
import {V} from '../gpu/geometry.ts'
import {clamp} from '../flight/math.ts'
import {ground} from '../flight/terrain.ts'
import {type Fixture,locate} from './contactGeometry.ts'
import {drift,readFree,type LooseSpec} from './loose.ts'
import {GripJoint,attitude,palmPoint,pressurePoint,type Palm} from './gripJoint.ts'
import {HandLoad,type Hold,type Mass,type Handle} from './handLoad.ts'
import type {HandSpace} from './handSpace.ts'

export type Material={name:string,mass:Mass,parts:Fixture[],rolling?:number,free?:LooseSpec}
export type Pickup=Handle&{
  /** Commander right, left, pilot right, left. */
  id:number,hand?:Palm
  /** A loose sliding grip allows feed only along the handle. */
  feed?:boolean
  /** A clevis or the moving end of a length of webbing, in body space. */
  attachment?:Matrix4
  /** Torque limit in N m. Zero leaves a swivel free. */
  force?:number
  torque?:number
  /** Angular play in an opposed grip. A keyed T does not roll. */
  play?:number
  lever?:boolean
}
export type Support={
  key:string,at:Matrix4
  /** Capture range of a socket or a receiving surface in m and rad. */
  range?:number,angle?:number
}
export type Work={
  /** State on a direct time link or first appearance. Never a target
   * for an item already in the world. */
  seed?:{frame:Matrix4,stand?:Support,velocity?:Vector3,spin?:Vector3}
  transfer?:GripJoint
  /** Target for the wrist. Never a source of translation. */
  aim:Matrix4,hands:Pickup[]
  /** Physical rest, clip or guide in reach of the load. */
  support?:Support
  /** Some releases need both hands, or a catch released first. */
  minimum?:number
  /** When unseating an item on a moving support, keep that support
   * current even if the operator fails to get a grip. */
  source?:Support
  ignore?:(name:string,part:Fixture)=>boolean
  /** From hand to hand: it rides in the glove that holds it, whatever it brushes against. */
  rides?:boolean
  ground?:(x:number,z:number)=>number
  constrain?:(body:HandLoad,step:number,u:number)=>void
}

// Taken over a little out of place, it settles into the glove at this pace, m/s, and turns no faster than this, rad/s.
const settling=.15,turning=12
// Used again in every step, so that a held thing makes no new ones.
const was=new Vector3(),step=new Vector3(),turned=new Quaternion(),upright=new Matrix4()
const signs=[-1,1]
/** Ground queries are sparse. Take extremities of the *rotated* part
 * so a long bar which falls on one end also acquires angular velocity. */
function floor(body:HandLoad,parts:Fixture[],terrain:NonNullable<Work['ground']>,step:number){
  let contact=false
  const at=body.frame()
  const hit=(p:Vector3,r:number)=>{
    const d=terrain(p.x,p.z)-p.y+r
    if(d<=0)return
    contact=true
    const dx=terrain(p.x-.012,p.z)-terrain(p.x+.012,p.z)
    const dz=terrain(p.x,p.z-.012)-terrain(p.x,p.z+.012)
    const n=V(dx,.024,dz).normalize()
    const foot=p.addScaledVector(n,-r)
    body.impact(foot,n,Math.min(.045,d)*n.y,.058)
    body.friction(foot,n,.73,step)
  }
  const up=V(0,1)
  for(const f of parts){
    const {shape:q,center:c,rotation:b,reach}=locate(f,at)
    if(c.y-terrain(c.x,c.z)>reach*1.45+.025)continue
    if(q.kind==='box'){
      for(const x of signs)for(const y of signs)for(const z of signs)
        hit(V(q.x*x,q.y*y,q.z*z).applyQuaternion(b).add(c),0)
    }else{
      const dir=up.clone().applyQuaternion(b)
      const rim=dir.clone().multiplyScalar(dir.y).sub(up).normalize().multiplyScalar(q.radius)
      for(const k of signs){
        const end=c.clone().addScaledVector(dir,k*q.half)
        if(q.kind==='capsule')hit(end,q.radius)
        else hit(end.add(rim),0)
      }
    }
  }
  return contact
}
const mounted=(s:Support)=>({...s,at:s.at.clone()})
const projected=(m:Matrix4,p:Vector3)=>p.clone().applyMatrix4(m)

/** A single rigid workpiece, with any combination of the four real
 * gloves. A rack holds until an actual grasp is made. A receiving
 * fixture cannot catch a body that has not arrived there. */
export class Workpiece{
  readonly body:HandLoad
  readonly joints=[0,1,2,3].map(id=>new GripJoint(id))
  private readonly mounts:(Matrix4|undefined)[]=[]
  readonly active:Hold[]=[]
  stand?:Support
  detached=false
  maxError=0
  constructor(public material:Material,initial:Matrix4,support?:Support){
    this.body=new HandLoad(material.mass,initial)
    if(support)this.place(support)
  }
  private place(s:Support){
    this.stand=mounted(s)
    const b=this.body
    b.center.copy(projected(s.at,b.spec.com))
    b.rotation.copy(attitude(s.at))
    b.stop()
  }
  get frame(){return this.body.frame()}
  private near(s:Support){
    const com=projected(s.at,this.body.spec.com)
    return this.body.center.distanceTo(com)<(s.range??.018)&&
      this.body.rotation.angleTo(attitude(s.at))<(s.angle??.145)
  }
  /** A contact can capture a body as soon as the bearing surface is
   * found. Do not let it bounce away for another frame before testing. */
  settle(s:Support){
    if(this.active.length||!this.near(s))return false
    this.place(s)
    return true
  }
  private hands(dt:number,w:Work){
    const at=this.frame,grips=this.active
    grips.length=0
    this.maxError=0
    for(const joint of this.joints){
      const h=w.hands.find(h=>h.id===joint.id)
      if(!h?.hand){joint.release();continue}
      const hand=h.hand
      const handle=h.attachment
      const mount=handle&&joint.holding?this.mounts[h.id]??handle:handle
      const g=joint.drive(hand,mount?at.clone().multiply(mount):at,h,dt,h.feed)
      this.mounts[h.id]=handle
      if(!g)continue
      if(handle)g.local.applyMatrix4(handle)
      // The fingertips, thumb and the palm may seat a few mm apart.
      // Force acts through the centre of pressure, not the visual mesh.
      const contact=pressurePoint(hand)
      if(h.half===0||h.lever)g.target.copy(contact)
      else g.target.add(contact.sub(palmPoint(hand)))
      g.force=h.force
      g.lever=h.lever
      g.torque=h.torque??6
      if(g.torque>0){
        const drive=attitude(w.aim)
        // The metacarpal constrains the axis of a closed grip. Allow
        // a little roll inside the glove as it steers, within wrist torque.
        const axis=h.axis.clone().normalize()
        if(handle)axis.transformDirection(handle)
        axis.applyQuaternion(drive)
        const palm=V(1).transformDirection(hand.glove)
        if(palm.dot(axis)<0)palm.negate()
        const turn=new Quaternion().setFromUnitVectors(axis,palm)
        const a=2*Math.acos(clamp(Math.abs(turn.w),0,1))
        drive.premultiply(new Quaternion().slerp(turn,Math.min(.38,(h.play??.075)/Math.max(.001,a))))
        g.rotation=drive
      }else g.rotation=undefined
      grips.push(g)
    }
  }
  private readonly seat={id:-1,local:new Vector3()}
  /** The glove that has it carries it. A second one takes over when the first has opened. */
  private ride(dt:number,w:Work){
    const {seat,body:b}=this,{local}=seat
    let g=this.active[0]
    for(const other of this.active)if(other.id===seat.id)g=other
    if(seat.id!==g.id){
      seat.id=g.id!
      local.copy(g.target).sub(b.center).applyQuaternion(turned.copy(b.rotation).invert()).add(b.spec.com)
    }
    was.copy(b.center)
    local.add(step.copy(g.local).sub(local).clampLength(0,settling*dt))
    b.rotation.rotateTowards(turned.setFromRotationMatrix(upright.extractRotation(w.aim)),turning*dt)
    b.center.copy(b.spec.com).sub(local).applyQuaternion(b.rotation).add(g.target)
    b.stop()
    b.velocity.copy(b.center).sub(was).divideScalar(dt)
    this.strain()
  }
  private strain(){
    const {center,rotation,spec}=this.body
    for(const {local,target} of this.active)
      this.maxError=Math.max(this.maxError,step.copy(local).sub(spec.com).applyQuaternion(rotation).add(center).distanceTo(target))
  }
  unhook(velocity:Vector3,spin:Vector3){
    this.stand=undefined
    this.detached=true
    this.body.velocity.copy(velocity)
    this.body.spin.copy(spin)
  }
  advance(dt:number,w:Work,space?:HandSpace){
    if(dt<=0){this.hands(0,w);return}
    if(this.stand){
      const support=[w.support,w.source].find(s=>s&&s.key===this.stand!.key)
      if(support)this.place(support)
    }
    const free=this.material.free
    const key=this.material.name
    const flying=free&&!this.stand&&readFree(key,this.body)
    this.hands(dt,w)
    if(flying&&this.active.length)readFree(key,this.body,true)
    if(this.stand){
      if(w.support?.key===this.stand.key||this.active.length<(w.minimum??1))return
      this.stand=undefined
      this.detached=true
    }
    if(free&&!this.active.length&&drift(key,this.body,free)){
      this.body.release()
      return
    }
    if(w.rides&&this.active.length){
      this.ride(dt,w)
      if(w.support&&this.near(w.support))this.place(w.support)
      return
    }
    this.seat.id=-1
    const {parts,name}=this.material
    // The small handle of a rod is inside the fist. A housing grip
    // has a known shell and still collides with the loaded palm.
    const hands=this.active.filter(g=>!w.hands.some(h=>h.id===g.id&&h.shell)).map(g=>g.id!)
    this.body.advance(dt,this.active,(b,h,u)=>{
      w.constrain?.(b,h,u)
      space?.solve(b,parts,u,name,hands,w.ignore?(n,part)=>!w.ignore!(n,part):undefined)
      const down=floor(b,parts,w.ground??ground,h)
      if(down&&this.material.rolling){
        // Rolling resistance from repeatedly flexing a soft wall.
        const loss=Math.exp(-h*this.material.rolling)
        b.spin.multiplyScalar(loss)
        b.velocity.multiplyScalar(loss)
      }
    })
    this.strain()
    if(w.support&&this.near(w.support))this.place(w.support)
  }
}
