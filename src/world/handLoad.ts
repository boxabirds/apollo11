import {Matrix4,Quaternion,type Vector3} from 'three'
import {V,M} from '../gpu/geometry.ts'
import {MOON_G} from '../flight/dynamics.ts'
import {clamp,smooth} from '../flight/math.ts'
import {locate,proximity,type Fixture} from './contactGeometry.ts'
import {gripSeat,handMatrices} from './glove.ts'
import glove from '../data/glove.json' with {type:'json'}

type Hand=Parameters<typeof handMatrices>[0]
export type Handle={point:Vector3,axis:Vector3,radius:number,half?:number,span?:number,shell?:Fixture[]}
export type Hold={
  /** Material point in the body and its seat in the moving glove. */
  local:Vector3,target:Vector3,weight:number
  /** A free swivel supplies no torque. A firm wrist can also turn the load. */
  rotation?:Quaternion,angular?:Vector3,lever?:boolean,torque?:number,id?:number,force?:number
}
export type Mass={mass:number,com:Vector3,inertia:Vector3}
export function rodMass(mass:number,length:number,com:Vector3,radius=.012):Mass{
  const transverse=mass*(length*length+3*radius*radius)/12
  return {mass,com,inertia:V(transverse,.5*mass*radius*radius,transverse)}
}
export function boxMass(mass:number,x:number,y:number,z:number,com=V()):Mass{
  return {mass,com,inertia:V(y*y+z*z,x*x+z*z,x*x+y*y).multiplyScalar(mass/12)}
}

// Parallel-axis theorem for fitted loads with coincident principal axes.
export function assemble(...parts:Mass[]):Mass{
  const mass=parts.reduce((m,p)=>m+p.mass,0)
  const com=parts.reduce((v,p)=>v.addScaledVector(p.com,p.mass),V()).divideScalar(mass)
  const inertia=V()
  for(const p of parts){
    const {x,y,z}=p.com.clone().sub(com)
    inertia.add(p.inertia).addScaledVector(V(y*y+z*z,x*x+z*z,x*x+y*y),p.mass)
  }
  return {mass,com,inertia}
}

// Closest point of a padded finger link to a finite handle. Project
// onto the supporting line, clamp to its ends, then solve again on the
// finger. Projecting the endpoints independently shortens oblique links.
function padSeparation(from:Vector3,end:Vector3,axis:Vector3,span:number,delta:Vector3,out:Vector3){
  delta.subVectors(end,from)
  const l2=delta.lengthSq(),dot=delta.dot(axis),d=from.dot(axis)
  const slope=from.dot(delta),denominator=l2-dot*dot
  const t=denominator<1e-12?0:clamp((d*dot-slope)/denominator)
  const run=clamp(d+t*dot,-span,span)
  const u=clamp((dot*run-slope)/Math.max(1e-12,l2))
  return out.copy(from).addScaledVector(delta,u).addScaledVector(axis,-run).length()
}

/** Contact and residual pressure from the same finger bones used to draw
 * the glove. Keep the thumb separate. A pinch needs both sides to touch. */
export function padContacts(hand:Hand,frame:Matrix4,handle:Handle,retained=false){
  const bones=handMatrices(hand)
  const solids=handle.shell?.map(p=>locate(p,frame))
  const sample=V(),away=V()
  const seat=handle.point.clone().applyMatrix4(frame)
  const axis=handle.axis.clone().transformDirection(frame)
  const span=handle.span??Infinity
  const size=hand.shaft?.parallel?hand.radius:handle.radius
  const point=V(),start=V(),d=V(),normal=V(),thumb=V(),pad=V()
  const contact=retained?.017:hand.pinch?.0045:.011
  let fingers=0,thumbGap=Infinity,padGap=Infinity
  for(const [i,{base,segments,radius}] of glove.fingers.entries()){
    let y=base[1],touch=false
    for(let j=0;j<=segments.length;j++){
      if(j)y-=segments[j-1]
      point.set(base[0],y,base[2]).applyMatrix4(bones[2+i*4+j])
      point.x*=-hand.k
      point.applyMatrix4(hand.glove).sub(seat)
      if(j>0){
        let distance=1,gap=1
        if(solids){
          // A handle on a housing is a region the fingers can take,
          // not a round rod. Test the actual surfaces of the housing.
          for(const b of solids)for(let step=0;step<=4;step++){
            sample.copy(start).lerp(point,step/4).add(seat)
            const g=proximity(sample,b,away)-radius
            if(g<gap){gap=g;normal.copy(away)}
          }
        }else{
          distance=padSeparation(start,point,axis,span,d,normal)
          gap=distance-size-radius
        }
        if(gap<contact)touch=true
        if(i===4?gap<thumbGap:gap<padGap){
          if(i===4)thumbGap=gap
          else padGap=gap
          const n=i===4?thumb:pad
          n.copy(normal).divideScalar(Math.max(1e-8,distance))
        }
      }
      start.copy(point)
    }
    if(touch&&i!==4)fingers++
  }
  const opposed=pad.dot(thumb)<=-.15
  return {fingers,thumb:thumbGap<contact,padGap,thumbGap,padNormal:pad,thumbNormal:thumb,opposed}
}

// Palm and fingertips come from the same bones used by the vertex shader.
// Measure on the *current* handle, independently of the requested reach.
// A free hand brushing past, an end outside the fist and a sideways strike
// all fail to make a load-bearing contact.
export function gripOn(hand:Hand,frame:Matrix4,handle:Handle,retained=false):Hold|undefined{
  const threshold=retained?.43:.69
  if(hand.curl<threshold)return
  const target=V(...gripSeat(hand.pinch)).applyMatrix4(hand.glove)
  const local=handle.point.clone(),direction=handle.axis.clone().normalize()
  const bearing=V(1,0,0).transformDirection(hand.glove)
  const world=direction.clone().transformDirection(frame)
  const alignment=Math.abs(world.dot(bearing))
  const across=alignment<(retained?.49:.649)
  // A finite tab or small loop can be pinched across its short axis.
  // In that case both pads must actually meet on opposing faces.
  if(across&&!(hand.pinch&&handle.span))return
  const seat=local.clone().applyMatrix4(frame)
  const run=target.clone().sub(seat).dot(world)
  const width=handle.half??.045
  if(Math.abs(run)>width+.018)return
  const along=clamp(run,-width,width)
  local.addScaledVector(direction,along)
  seat.addScaledVector(world,along)
  const gap=target.distanceTo(seat)
  const size=hand.shaft?.parallel?hand.radius:handle.radius
  if(gap>Math.min(.041,.014+size)+(retained?.014:0))return
  const {fingers,thumb,opposed}=padContacts(hand,frame,handle,retained)
  if(hand.pinch&&!opposed)return
  if(handle.shell&&(!thumb||fingers<2))return
  if(!fingers||!thumb&&(hand.pinch||fingers<(retained?2:3)))return
  return {local,target,weight:smooth(.38,.88,hand.curl)}
}

// A reaching arm may be so much short of its handle in the first picture, m, with the fingers still on it.
const keptSlack=.03
/** The hold of a hand that took the handle before this picture, after a jump in time. The palm
 * must be at the handle and some of the fingers on it. How the palm lies along the handle says
 * nothing: a hand turns on what it holds, and only a new grasp has to be lined up. */
export function keptOn(hand:Hand,frame:Matrix4,handle:Handle):Hold|undefined{
  const target=V(...gripSeat(hand.pinch)).applyMatrix4(hand.glove)
  const direction=handle.axis.clone().normalize(),width=handle.half??.045
  const along=clamp(target.clone().applyMatrix4(frame.clone().invert()).sub(handle.point).dot(direction),-width,width)
  const local=handle.point.clone().addScaledVector(direction,along)
  const size=hand.shaft?.parallel?hand.radius:handle.radius
  if(target.distanceTo(local.clone().applyMatrix4(frame))>Math.min(.041,.014+size)+keptSlack)return
  const {fingers,thumb}=padContacts(hand,frame,handle,true)
  if(!fingers&&!thumb)return
  return {local,target,weight:smooth(.38,.88,hand.curl)}
}

const basis=[V(1),V(0,1),V(0,0,1)]
const small=1e-9
const angleVector=(q:Quaternion)=>{
  const n=Math.hypot(q.x,q.y,q.z)
  const a=n<small?2:2*Math.atan2(n,Math.abs(q.w))/n
  return V(q.x,q.y,q.z).multiplyScalar(q.w<0?-a:a)
}
const turn=(q:Quaternion,axis:Vector3,dt:number)=>{
  const n=axis.length()
  if(n>small)q.premultiply(new Quaternion().setFromAxisAngle(axis.clone().divideScalar(n),n*dt)).normalize()
}

/** A rigid load under gravity with unilateral contacts and one or more
 * moving point constraints. All motion is in metres and crew seconds.
 * The rendering origin can be anywhere on the part. Integrate at the
 * centre of mass so a release preserves linear and angular velocity. */
export class HandLoad{
  readonly center:Vector3
  readonly rotation:Quaternion
  readonly velocity=V()
  readonly spin=V()
  get mass(){return this.spec.mass}
  support=0
  private readonly inverse:Vector3
  private previous=new Map<number,Hold>()
  constructor(public spec:Mass,at:Matrix4,readonly gravity=MOON_G){
    this.center=spec.com.clone().applyMatrix4(at)
    this.rotation=new Quaternion().setFromRotationMatrix(at).normalize()
    this.inverse=V(1,1,1).divide(spec.inertia)
  }
  /** Latch or remove an aligned load already moving with the assembly. */
  mount(next:Mass){
    const center=next.com.clone().applyMatrix4(this.frame())
    this.velocity.copy(this.at(center))
    this.center.copy(center)
    this.spec=next
    this.inverse.set(1,1,1).divide(next.inertia)
  }
  frame(){
    return M().makeRotationFromQuaternion(this.rotation)
      .setPosition(this.spec.com.clone().applyQuaternion(this.rotation).negate().add(this.center))
  }
  private inv(v:Vector3){
    return v.clone().applyQuaternion(this.rotation.clone().conjugate()).multiply(this.inverse).applyQuaternion(this.rotation)
  }
  at(point:Vector3){
    return this.spin.clone().cross(point.clone().sub(this.center)).add(this.velocity)
  }
  stop(){
    this.spin.setScalar(0)
    this.velocity.setScalar(0)
    this.release()
  }
  // On a handoff to a free rigid body keep momentum, but discard
  // all interpolation anchors from the previous grasp.
  release(){
    this.support=0
    this.previous.clear()
  }
  friction(point:Vector3,normal:Vector3,mu:number,dt:number){
    const tangent=this.at(point)
    tangent.addScaledVector(normal,-tangent.dot(normal))
    const v=tangent.length()
    if(v<1e-9)return
    tangent.divideScalar(v)
    const axis=point.clone().sub(this.center).cross(tangent)
    const spin=this.inv(axis)
    const impulse=Math.min(v/(1/this.mass+axis.dot(spin)),this.mass*this.gravity*dt*mu)
    this.velocity.addScaledVector(tangent,-impulse/this.mass)
    this.spin.addScaledVector(spin,-impulse)
  }
  /** Normal impulse at the working end of a tool pivoting about a
   * closed grip. The reaction at the pivot preserves its instantaneous
   * velocity. For a single swing axis, the change in angular speed
   * is the normal speed change divided by the moment arm. */
  strike(point:Vector3,normal:Vector3,depth:number,seat:Vector3,relative:Vector3,restitution:number){
    const pivot=seat.clone().applyMatrix4(this.frame())
    const velocity=this.at(pivot)
    const arm=point.clone().sub(pivot).cross(normal)
    if(arm.lengthSq()<1e-6){this.impact(point,normal,depth,restitution,relative);return}
    const speed=this.at(point).sub(relative).dot(normal)
    const angular=arm.clone().divideScalar(arm.lengthSq())
    if(depth>0){
      turn(this.rotation,angular,depth)
      this.center.add(pivot.clone().sub(seat.clone().applyMatrix4(this.frame())))
    }
    if(speed<0){
      this.spin.addScaledVector(angular,-(1+restitution)*speed)
      this.velocity.copy(velocity).add(arm.crossVectors(this.spin,this.center.clone().sub(pivot)))
    }
  }
  impact(point:Vector3,normal:Vector3,depth:number,restitution=0,relative=V(),inverseOther=0){
    const speed=this.at(point).sub(relative).dot(normal)
    const axis=point.clone().sub(this.center).cross(normal)
    const w=this.inv(axis),k=1/this.mass+axis.dot(w)
    if(depth>0){
      const dl=depth/k
      this.center.addScaledVector(normal,dl/this.mass)
      turn(this.rotation,w,dl)
    }
    // Projection clears the full overlap. Only the finite contact
    // impulse changes momentum at an impact with another moving limb.
    if(speed>=0)return
    const impulse=-(1+restitution)*speed/(k+inverseOther)
    this.velocity.addScaledVector(normal,impulse/this.mass)
    this.spin.addScaledVector(w,impulse)
  }
  private tick(dt:number,grips:Hold[]){
    const from=this.center.clone(),before=this.rotation.clone()
    this.center.addScaledVector(this.velocity,dt)
    this.center.y-=.5*this.gravity*dt*dt
    this.velocity.y-=this.gravity*dt
    const predicted=this.center.clone()
    turn(this.rotation,this.spin,dt)
    if(!grips.length)return 0
    const active=grips.map(g=>({...g,r:g.local.clone().sub(this.spec.com),lambda:V()}))
    const inertia=V(1,1,1).divide(this.inverse)
    const strength=active.reduce((n,g)=>n+g.weight,0)
    // A wrist supplies a finite couple. With a single free pivot the
    // eccentric weight alone will turn the load about the grasp.
    for(const grip of active)if(grip.rotation&&!(active.length===1&&grip.lever)){
      const error=angleVector(grip.rotation.clone().multiply(this.rotation.clone().invert()))
      const torque=grip.torque??7
      const fraction=grip.weight/Math.max(1,strength)
      // Damp the relative angular velocity. A pure position servo
      // oscillates when support crosses the centre of mass at a handoff.
      const stiffness=56,rate=(grip.angular??V()).clone().sub(this.spin)
      const response=error.multiplyScalar(stiffness**2).addScaledVector(rate,stiffness*1.3)
        .applyQuaternion(this.rotation.clone().invert()).multiply(inertia)
      response.clampLength(0,torque*fraction).applyQuaternion(this.rotation)
      turn(this.rotation,this.inv(response),dt*dt)
    }
    const point=V(),delta=V(),axis=V()
    for(let i=0;i<7;i++){
      for(const g of active){
        const alpha=.000006/(Math.max(.08,g.weight)*dt*dt)
        for(const dir of basis){
          point.copy(g.r).applyQuaternion(this.rotation)
          const separation=delta.copy(this.center).add(point).sub(g.target).dot(dir)
          axis.crossVectors(point,dir)
          const rot=this.inv(axis)
          let dl=-(separation+alpha*g.lambda.dot(dir))/(1/this.mass+axis.dot(rot)+alpha)
          if(g.force){
            // A blocked wrist yields before the position servo can
            // inject the energy of a deeply interpenetrating target.
            const along=g.lambda.dot(dir)
            const cap=g.force*g.weight*dt*dt
            const limit=Math.sqrt(Math.max(0,cap*cap-g.lambda.lengthSq()+along*along))
            dl=clamp(dl+along,-limit,limit)-along
          }
          g.lambda.addScaledVector(dir,dl)
          this.center.addScaledVector(dir,dl/this.mass)
          turn(this.rotation,rot,dl)
        }
      }
    }

    // A hand holding the end of a post must turn the whole camera
    // around the grip. Limit the approach rate to one we can brake at
    // the available torque, including the parallel-axis term.
    if(active.length===1&&active[0].rotation&&active[0].lever){
      const g=active[0],radius=g.r
      const local=this.rotation.clone().invert()
      const moment=(a:Vector3)=>a.clone().multiply(inertia).addScaledVector(a,this.mass*radius.lengthSq())
        .addScaledVector(radius,-this.mass*radius.dot(a))
      const error=angleVector(g.rotation!.clone().multiply(local)).applyQuaternion(local)
      const max=(g.torque??7)*g.weight
      const rate=angleVector(this.rotation.clone().multiply(before.clone().conjugate())).divideScalar(dt)
      const relative=(g.angular??V()).clone().sub(rate).applyQuaternion(local)
      // Twisting about a long handle takes far less torque than
      // swinging its far end. Allocate one finite wrist torque budget.
      const axis=radius.clone().normalize()
      const twist=axis.clone().multiplyScalar(error.dot(axis))
      const roll=axis.clone().multiplyScalar(relative.dot(axis))
      const deflect=(position:Vector3,velocity:Vector3,budget:number,gain:number,damping:number)=>{
        const effort=moment(position).length()
        const limit=Math.sqrt(1.5*budget/Math.max(effort,1e-9))
        const delta=position.multiplyScalar(Math.min(gain,limit)).add(velocity).multiplyScalar(damping)
        return delta.multiplyScalar(Math.min(1,budget/Math.max(1e-9,moment(delta).length())))
      }
      const lean=deflect(error.sub(twist),relative.sub(roll),max,18,42)
      const change=deflect(twist,roll,Math.min(max,1.26),20,44).add(lean)
      const torque=moment(change).length()
      const base=radius.clone().applyQuaternion(this.rotation)
      turn(this.rotation,change.applyQuaternion(this.rotation),dt*dt*Math.min(1,max/Math.max(torque,1e-9)))
      this.center.add(base.sub(radius.clone().applyQuaternion(this.rotation)))
    }
    this.velocity.subVectors(this.center,from).divideScalar(dt)
    this.velocity.y-=.5*this.gravity*dt
    this.spin.copy(angleVector(this.rotation.clone().multiply(before.conjugate()))).divideScalar(dt)
    return (this.center.y-predicted.y)*this.mass/(dt*dt)
  }
  /** Substep moving grips as well as the object. A second hand taking
   * the load starts at the existing seat, never at the giver's palm. */
  advance(dt:number,grips:Hold[],collision?:(body:HandLoad,dt:number,u:number)=>void){
    if(dt<=0)return
    const active=grips.filter(g=>g.weight>0)
    const n=Math.max(1,Math.ceil(dt*120-1e-8)),step=dt/n
    const frame=this.frame()
    const starts=active.map((g,i)=>this.previous.get(g.id??i))
    const start=active.map((g,i)=>starts[i]?.target??g.local.clone().applyMatrix4(frame))
    const rotation=active.map((_,i)=>starts[i]?.rotation??this.rotation.clone())
    const angular=active.map((g,i)=>g.rotation&&angleVector(g.rotation.clone().multiply(rotation[i].clone().conjugate())).divideScalar(dt))
    let support=0
    for(let i=1;i<=n;i++){
      const u=i/n
      const aims=active.map((g,j)=>({...g,target:start[j].clone().lerp(g.target,u),
        local:starts[j]?.local.clone().lerp(g.local,u)??g.local,
        angular:angular[j],rotation:g.rotation&&rotation[j].clone().slerp(g.rotation,u)}))
      support+=this.tick(step,aims)
      collision?.(this,step,u)
    }
    this.support=support/n
    this.previous.clear()
    active.forEach((g,i)=>this.previous.set(g.id??i,{...g,target:g.target.clone(),rotation:g.rotation?.clone()}))
  }
}
