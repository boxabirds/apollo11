import type {Matrix4,Vector3} from 'three'
import {clamp} from '../flight/math.ts'
import {MOON_G} from '../flight/dynamics.ts'
import {GripJoint,pressurePoint} from './gripJoint.ts'
import type {Pickup} from './workpiece.ts'
import type {Fixture} from './contactGeometry.ts'
import type {HandSpace} from './handSpace.ts'

type Travel={
  /** Metres of travel on a guide, radians on a hinge. */
  range:readonly [number,number]
  frame:(q:number)=>Matrix4
  handFrame?:(q:number,id:number)=>Matrix4
  hands:Pickup[]
  parts?:Fixture[]
  body?:(q:number)=>Matrix4
  links?:(q:number)=>{base:Matrix4,parts:Fixture[]}[]
  minimum?:number
  ignore?:(name:string)=>boolean
  /** Without a hand a detent holds position. On a free hinge use the
   * moment of inertia about the pivot divided by mass, in m². A slider
   * has a unit mass coefficient. */
  free?:{com:Vector3,inertia:number}
  deflection?:number
  rate?:number
}
const at=(p:Vector3,m:Matrix4)=>p.clone().applyMatrix4(m)

/** A pin, hinge or guide removes five degrees of freedom. Project the
 * displacement of the loaded palms onto the tangent of the remaining
 * one. The time of a cue never supplies the displacement. */
export class Guide{
  readonly joints=[0,1,2,3].map(id=>new GripJoint(id))
  readonly active:number[]=[]
  speed=0
  stopped=false
  constructor(public q:number){}
  release(){
    this.active.length=0
    for(const joint of this.joints)joint.release()
  }
  drive(dt:number,travel:Travel,space?:HandSpace){
    const {frame,hands,parts,range:[lo,hi],free}=travel
    const base=frame(this.q)
    this.active.length=0
    const grips=[]
    for(const joint of this.joints){
      const h=hands.find(g=>g.id===joint.id)
      if(!h?.hand){joint.release();continue}
      const mount=travel.handFrame?.(this.q,joint.id)??base
      const held=joint.drive(h.hand,mount,h,dt,h.feed)
      if(!held)continue
      this.active.push(h.id)
      const point=held.local
      grips.push({point,id:h.id,start:at(point,mount),target:pressurePoint(h.hand),weight:held.weight})
    }
    if(grips.length<(travel.minimum??1))grips.length=0
    const collision=(q:number,u:number)=>{
      if(!space)return 0
      let depth=parts?.length?space.depth((travel.body??frame)(q),parts,u,this.active,travel.ignore):0
      if(travel.links)for(const link of travel.links(q)){
        depth=Math.max(depth,space.depth(link.base,link.parts,u,this.active,travel.ignore))
      }
      return depth
    }
    this.stopped=false
    if(!grips.length&&!free)this.speed=0
    if(dt<=0||!grips.length&&!free)return base
    const steps=Math.ceil(dt*120-1e-8),h=dt/steps
    for(let j=1;j<=steps;j++){
      const f=j/steps,q=this.q
      const eps=q+.00005>hi?-.00005:.00005,here=frame(q),ahead=frame(q+eps)
      let next=q
      if(grips.length){
        let numerator=0,denominator=0
        for(const g of grips){
          const spot=at(g.point,travel.handFrame?.(q,g.id)??here)
          const tangent=at(g.point,travel.handFrame?.(q+eps,g.id)??ahead).sub(spot).divideScalar(eps)
          const err=g.start.clone().lerp(g.target,f).sub(spot)
          numerator+=g.weight*tangent.dot(err)
          denominator+=g.weight*tangent.lengthSq()
        }
        const cap=travel.rate??5
        if(free&&travel.deflection){
          // Force through the real contact point, projected onto the
          // hinge. The sign of the torque can change as support moves
          // from one skid to the other. Momentum survives that change.
          const height=(q:number,m:Matrix4)=>at(free.com,travel.body?.(q)??m).y
          const slope=(height(q+eps,ahead)-height(q,here))/eps
          const stiffness=MOON_G/travel.deflection
          const torque=stiffness*numerator-MOON_G*slope
          const damping=0.42*Math.sqrt(free.inertia*denominator*stiffness)
          const speed=(this.speed*free.inertia+torque*h)/(free.inertia+damping*h)
          this.speed=clamp(speed,-cap,cap)
          next+=this.speed*h
        }else{
          next+=clamp(numerator/Math.max(denominator,1e-10),-cap*h,cap*h)
          this.speed=(next-q)/h
        }
      }else if(free){
        const dy=(at(free.com,travel.body?.(q+eps)??ahead).y-at(free.com,travel.body?.(q)??here).y)/eps
        const acceleration=-MOON_G*dy/free.inertia
        next+=h*(this.speed+.5*h*acceleration)
        this.speed+=h*acceleration
      }
      if(next<=lo||next>=hi)this.speed=0
      next=clamp(next,lo,hi)
      if(Math.abs(next-q)>1e-8&&collision(next,f)>.0002){
        let a=q,b=next
        const limit=collision(q,f)+.00003
        if(collision(next,f)>limit){
          for(let i=0;i<9;i++){
            const mid=(a+b)/2
            if(collision(mid,f)>limit)b=mid
            else a=mid
          }
          next=a
          this.stopped=true
          this.speed=0
        }
      }
      this.q=next
    }
    return frame(this.q)
  }
}
