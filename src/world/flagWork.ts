import {Quaternion,type Matrix4,type Vector3} from 'three'
import {V,M,Z,child,type Frame} from '../gpu/geometry.ts'
import {clamp,smooth} from '../flight/math.ts'
import {ground} from '../flight/terrain.ts'
import type {State} from '../flight/state.ts'
import {carrier,staff} from '../data/flagKit.ts'
import {unpackDelay,flagDepth} from '../flight/flagProgram.ts'
import {MOON_G} from '../flight/dynamics.ts'
import {origin,pos} from './fieldKit.ts'
import {insertion,type flagAssembly} from './flagKit.ts'
import {CaseWork} from './caseWork.ts'
import {shoes,bundleSide,lowerLoad,upperLoad,receiveY,carryY} from './flagCarrier.ts'
import type {Skeleton} from './body.ts'
import {GripJoint,attitude,pressurePoint,type Palm} from './gripJoint.ts'
import type {HandSpace} from './handSpace.ts'
import {pill} from './contactGeometry.ts'
import {HandLoad,rodMass,type Hold} from './handLoad.ts'

type Plan=ReturnType<typeof flagAssembly>
const upright=V(0,1,0),across=V(1)
const tip=staff.height
const half=Math.PI/2
const lowerMetal=pill(staff.radius,staff.lower/2-staff.radius,M(0,staff.lower/2))
const upperMetal=pill(staff.upper,tip/2-staff.upper,M(0,tip/2))
const mainPole=pill(staff.radius,staff.total/2-staff.radius,M(0,staff.total/2))
const crossbar=(y:number,angle:number)=>pill(staff.sleeve,(staff.reach+staff.nose)*.5-staff.sleeve,
  M(carrier.bar,y).multiply(Z(angle-half)).multiply(M(0,(staff.reach+staff.nose)*.5)))

const topMass=()=>rodMass(upperLoad.mass,tip,V(.014,upperLoad.offset+carryY),.034)
const bottomMass=()=>rodMass(lowerLoad.mass,staff.lower,V(0,lowerLoad.offset+receiveY),staff.radius)
const seatHeight=staff.lower-staff.seat
const pivotOf=(upper:Matrix4)=>child(upper,carrier.bar,tip,0)
const armOf=(upper:Matrix4,angle:number)=>pivotOf(upper).multiply(Z(angle))
const topOf=(lower:Matrix4)=>child(lower,0,seatHeight,0)
const joinedMass=()=>rodMass(lowerLoad.mass+upperLoad.mass,staff.total,
  V(.104,(bottomMass().com.y*lowerLoad.mass+(seatHeight+.805)*upperLoad.mass)/(lowerLoad.mass+upperLoad.mass)),.338)

function at(body:HandLoad,frame:Matrix4){
  body.rotation.copy(attitude(frame))
  body.center.copy(body.spec.com).applyMatrix4(frame)
}
function stop(body:HandLoad){
  body.velocity.setScalar(0)
  body.spin.setScalar(0)
}
function close(a:Matrix4,b:Matrix4){
  return origin(a).distanceTo(origin(b))<.033&&upright.clone().transformDirection(a).angleTo(upright.clone().transformDirection(b))<.085
}

// Two separate poles until the end actually enters the socket. The
// carrier leaves only one degree of freedom until the spring lips yield.
class Pole{
  readonly body:HandLoad
  readonly hands=[0,1,2,3].map(id=>new GripJoint(id))
  readonly grips:Hold[]=[]
  readonly bed:Matrix4
  inRack:boolean
  constructor(readonly upper:boolean,frame:Matrix4,readonly rack:Matrix4,shift:number){
    this.body=new HandLoad(upper?topMass():bottomMass(),frame)
    this.bed=child(rack,upper?carrier.upperX:carrier.lowerX,upper?carrier.topY:carrier.footY,carrier.shaftZ,0,upper?Math.PI:0)
    this.inRack=shift<.11
  }
  // A pressure grip is free to feed stock along its axis when the
  // fingers relax. A closed fist stays on the same piece of metal.
  hold(id:number,hand:Palm|undefined,aim:Matrix4,y:number,dt:number,side=0,slide=false){
    const joint=this.hands[id]
    const point=V(side,y)
    if(!joint.holding&&hand&&pressurePoint(hand).distanceTo(point.clone().applyMatrix4(aim))>.019)return
    const g=joint.drive(hand,this.body.frame(),{point,axis:upright,
      half:.052,radius:staff.radius+side},dt,slide)
    if(!g)return
    // The contact patch moves inside the palm as the rubber compresses.
    g.target=pressurePoint(hand!)
    // Direct the wrist along the tool. The moment a suited wrist can
    // generate is finite. Torque never acts in the absence of a grasp.
    g.rotation=attitude(aim)
    g.torque=5.5
    this.grips.push(g)
    return g
  }
  guides(){
    if(!this.inRack)return
    const slide=V(0,0,1).transformDirection(this.rack)
    const away=this.body.center.clone().sub(this.body.spec.com.clone().applyMatrix4(this.bed))
    const x=clamp(away.dot(slide),0,.117)
    const speed=this.body.velocity.dot(slide)
    if(x>.106&&this.grips.length){
      this.inRack=false
      return
    }
    at(this.body,this.bed)
    this.body.center.addScaledVector(slide,x)
    this.body.velocity.copy(slide).multiplyScalar(x>0?speed:Math.max(0,speed))
    this.body.spin.setScalar(0)
  }
}

// A pin hinge carries the deployed cross tube and nylon. Before the
// over-centre catch closes, losing the lifting hand lets the arm fall.
export class FlagHinge{
  private previous?:number
  velocity=0
  latched=false
  folded=true
  travel=0
  speed=0
  constructor(public angle=-half){}
  advance(dt:number,pivot:Matrix4,lift?:{point:Vector3,along:number,weight:number},pull?:number){
    if(this.folded&&!lift)return
    this.folded=false
    const steps=Math.max(1,Math.ceil(dt*180-1e-7)),h=dt/steps
    const mass=.265,length=staff.reach
    const I=mass*length*length/3
    const down=V(0,-MOON_G,0).applyQuaternion(attitude(pivot).invert())
    const grasp=lift?.point.clone().applyMatrix4(pivot.clone().invert())
    const goal=grasp&&Math.atan2(grasp.y,grasp.x)
    const first=this.previous??goal??this.angle
    const speed=goal===undefined?0:clamp((goal-first)/dt,-2.3,2.3)
    this.previous=goal
    for(let i=0;i<steps;i++){
      const sa=Math.sin(this.angle),ca=Math.cos(this.angle)
      const weight=mass*length*.5*(ca*down.y-sa*down.x)
      let torque=weight-.064*this.velocity
      if(lift&&grasp){
        const arm=Math.max(.075,lift.along)
        const miss=Math.sin((goal??this.angle)-speed*(dt-i*h)-this.angle)
        const force=clamp((miss*920+(speed-this.velocity)*52)*I,-33*arm,33*arm)
        torque+=force*lift.weight
      }
      if(this.latched)torque+=-16*this.angle-1.73*this.velocity
      this.velocity+=h*torque/I
      this.angle+=h*this.velocity
      if(lift&&this.angle>.023)this.latched=true
      const limit=this.latched?0:-half
      if(this.angle<limit||this.angle>.068){
        this.angle=clamp(this.angle,limit,.068)
        this.velocity=0
      }
      // A seized telescoping tube takes up its measured play. The
      // end stop and static friction prevent further travel.
      const effort=pull===undefined?0:clamp(2300*(pull-this.travel),-13,13)
      const acc=(effort-166*this.travel-8*this.speed)/.068
      this.speed+=h*acc
      this.travel+=h*this.speed
      if(this.travel<0||this.travel>staff.play){
        this.travel=clamp(this.travel,0,staff.play)
        this.speed=0
      }
    }
  }
}

function floor(body:HandLoad,points:Vector3[]){
  const frame=body.frame()
  for(const local of points){
    const foot=local.clone().applyMatrix4(frame)
    const depth=ground(foot.x,foot.z)-foot.y
    if(depth>0){
      body.impact(foot,upright,depth,.03)
      const v=body.at(foot);v.y=0
      if(v.lengthSq()>1e-12)body.impact(foot,v.normalize().negate(),0)
    }
  }
}

/** A runtime instance is owned by a single walk. Cue sheets move the
 * shoulders, hands and fingers. Only contact, gravity, loads, the carrier,
 * the socket and the ground can move or support the actual hardware. */
export class WorkingFlag{
  readonly top:Pole
  readonly bottom:Pole
  readonly hinge:FlagHinge
  readonly lift=new GripJoint(0)
  readonly pull=new GripJoint(3)
  private pullZero=0
  joined?:HandLoad
  private guided=false
  private contact?:Vector3
  depth=0
  seat=0
  planted=false
  constructor(plan:Plan){
    const p=plan.carrier
    this.top=new Pole(true,plan.upper,p.bed,p.topShift)
    this.bottom=new Pole(false,plan.lower,p.bed,p.footShift)
    this.hinge=new FlagHinge(plan.hinge)
    this.hinge.latched=plan.clock>=4.9
    this.hinge.folded=plan.clock<=2.531
    this.hinge.travel=plan.span-staff.reach
    this.seat=plan.seat
    this.guided=this.seat>0
    if(this.seat>=staff.seat)this.join()
    if(plan.clock>16.4){
      const point=origin(plan.lower)
      this.depth=Math.max(0,ground(point.x,point.z)-point.y)
      this.planted=plan.clock>=20.3
    }
  }
  private join(){
    const bottom=this.bottom.body
    this.joined=new HandLoad(joinedMass(),bottom.frame())
    this.joined.velocity.copy(bottom.at(this.joined.center))
    this.joined.spin.copy(bottom.spin)
  }
  private mate(dt:number){
    const hi=this.top.body,lo=this.bottom.body
    const top=hi.frame(),foot=lo.frame(),mouth=child(foot,0,staff.lower,0)
    if(!close(top,mouth)&&!this.guided)return
    const axis=upright.clone().applyQuaternion(lo.rotation)
    const delta=origin(top).sub(origin(mouth))
    const gap=delta.dot(axis),distance=delta.addScaledVector(axis,-gap).length()
    if(!this.seat&&gap>.028){this.guided=false;return}
    // The crew feel for the mouth and centre the tapered end with both
    // wrists. Outside the capture range there is no constraint to pull
    // the poles together. Inside, the bearing surfaces take over.
    const guiding=this.top.grips.length&&this.bottom.grips.length
    if(!this.seat&&(!guiding||distance>.017)){this.guided=false;return}
    if(gap<.018&&distance<=.017)this.guided=true
    // Close the small remaining radial error at the guide even when
    // the rate increases. Enforce the bore constraint on every step.
    const u=this.guided?1:Math.min(1,dt*.69/Math.max(1e-8,distance))
    const residual=distance*(1-u)
    const next=attitude(top).slerp(lo.rotation,u)
    const tilt=upright.clone().applyQuaternion(next).angleTo(axis)
    const possible=insertion(-gap,residual,tilt)
    this.seat=possible
    const center=origin(mouth).addScaledVector(delta,1-u).addScaledVector(axis,Math.max(0,gap)-possible)
    const guided=M().makeRotationFromQuaternion(next).setPosition(center)
    at(hi,guided)
    const feed=clamp(hi.velocity.clone().sub(lo.velocity).dot(axis),-.25,.25)
    hi.velocity.copy(lo.at(hi.center)).addScaledVector(axis,feed)
    hi.spin.copy(lo.spin)
    if(this.seat>=staff.seat)this.join()
  }
  private soil(body:HandLoad,h:number){
    const end=origin(body.frame())
    const surface=ground(end.x,end.z)
    const wanted=surface-end.y
    if(wanted<0&&this.depth<=0)return
    const holding=this.top.grips.length+this.bottom.grips.length
    if(!this.contact)this.contact=end.clone().setY(surface)
    if(holding&&wanted>this.depth){
      // Model the upper four and a half inches as loose powder and
      // the last two and a half as the resistant compacted layer.
      const resistance=smooth(.109,.118,this.depth)
      const speed=.215-.129*resistance
      this.depth=Math.min(flagDepth,this.depth+speed*h,wanted)
    }
    if(wanted>this.depth)body.impact(end,upright,wanted-this.depth)
    if(this.depth>.001){
      // The soil holds the shaft at the entry point. Let the crew
      // pivot and twist it in that hole, with increasing lateral
      // resistance as the buried length grows.
      const buried=pos(body.frame(),0,this.depth,0)
      const inward=this.contact.clone().sub(buried);inward.y=0
      const d=inward.length()
      if(d>1e-7)body.impact(buried,inward.divideScalar(d),d*smooth(.001,.012,this.depth))
    }
    if(!holding&&this.depth>.075){
      this.planted=true
      stop(body)
    }
  }
  advance(plan:Plan,dt:number,crew:(Skeleton|undefined)[],space?:HandSpace){
    if(this.planted)return
    const {top,bottom,hinge}=this
    const t=plan.clock,unpack=plan.carrier.elapsed-unpackDelay
    const [right,left]=crew[0]?.limbs??[],[second,outer]=crew[1]?.limbs??[]
    bottom.grips.length=top.grips.length=0
    const sliding=smooth(.278,1.807,t),changing=smooth(11.545,12.535,t)
    const leftY=(carryY+(.623-carryY)*sliding)*(1-changing)+.206*changing
    const side=bundleSide*(1-smooth(2.288,2.531,t))
    const folded=hinge.folded
    const upper=top.body.frame()
    const pivot=pivotOf(upper),arm=armOf(upper,hinge.angle)
    const slide=child(arm,staff.reach+hinge.travel,0,0)
    top.hold(1,left,plan.upper,leftY,dt,side,sliding>0&&sliding<1||side>0&&side<bundleSide)
    const r=t>2.16&&t<9.602?right:undefined
    const catchPoint=this.lift.drive(r,arm,{point:V(.124),axis:across,half:.083,radius:staff.sleeve+(folded?bundleSide:0)},dt)
    if(catchPoint){
      const local=catchPoint.local.clone().applyMatrix4(arm).applyMatrix4(upper.clone().invert())
      // When the left hand opens, the right hand alone bears the
      // folded assembly. Once both hold it the crossbar can pivot.
      if(!top.grips.length||folded){
        const center=V(.14,0,0).applyMatrix4(arm).applyMatrix4(upper.clone().invert())
        center.x-=bundleSide*(1-smooth(2.705,3.165,t))
        top.grips.push({...catchPoint,local:center,rotation:attitude(plan.upper),torque:6,target:pressurePoint(right!)})
      }
    }
    const pulling=this.pull.holding
    const reach=outer&&pressurePoint(outer).distanceTo(pos(slide,.015,.003,0))<(pulling?.018:.004)
    const fly=this.pull.drive(reach?outer:undefined,slide,
      {point:V(.014),axis:across,half:.018,radius:.009},dt)
    let strain:number|undefined
    if(fly){
      const direction=across.clone().transformDirection(arm)
      const x=pressurePoint(outer!).sub(origin(arm)).dot(direction)
      if(!pulling)this.pullZero=staff.reach+.015
      strain=x-this.pullZero
    }
    if(t>10.39&&t<12.92){
      const y=Math.min(.817,1.487-origin(plan.upper).y+origin(plan.site).y)
      top.hold(0,t<12.59?right:undefined,plan.upper,y,dt,0,t>=10.6)
    }else top.hands[0].release()
    if(t>=12.92)bottom.hold(0,right,plan.lower,1.068,dt)
    else if(t===0&&unpack>7)bottom.hold(0,right,plan.lower,.47,dt)
    else bottom.hands[0].release()
    if(unpack>12.4){
      const y=t===0?receiveY+plan.carrier.rest:receiveY+.018*smooth(11.42,13.755,t)
      bottom.hold(2,second,plan.lower,y,dt,0,t===0||t>11.42&&t<13.755)
    }else bottom.hands[2].release()
    if(!dt)return
    const cross=crossbar(tip+(this.joined?seatHeight:0),hinge.angle)
    if(this.joined){
      const body=this.joined
      const grips=bottom.grips.concat(top.grips.map(g=>({...g,local:g.local.clone().addScaledVector(upright,seatHeight)})))
      body.advance(dt,grips,(b,h,u)=>{
        space?.solve(b,[mainPole,cross],u,'staff',[0,1,2,3])
        this.soil(b,h)
        if(!grips.length&&!this.planted)floor(b,[V(),V(0,staff.total),V(staff.reach,staff.total)])
      })
      at(bottom.body,body.frame())
      at(top.body,topOf(body.frame()))
    }else{
      bottom.body.advance(dt,bottom.grips,(b,h,u)=>{
        if(!bottom.inRack)space?.solve(b,[lowerMetal],u,'lower',[0,2])
        if(bottom.inRack)bottom.guides()
        else floor(b,[V(),V(0,staff.lower)])
      })
      top.body.advance(dt,top.grips,(b,h,u)=>{
        if(!top.inRack)space?.solve(b,[upperMetal,cross],u,'upper',[0,1,3])
        if(top.inRack)top.guides()
        else floor(b,[V(),V(0,tip),pos(armOf(M(),hinge.angle),staff.reach,0,0)])
      })
      this.mate(dt)
    }
    const current=pivotOf(top.body.frame())
    hinge.advance(dt,current,catchPoint&&t>2.79&&top.hands[1].holding?{point:pressurePoint(right!),weight:catchPoint.weight,along:.14}:undefined,strain)
  }
  draw(plan:Plan,f:Frame){
    const lower=this.bottom.body.frame(),upper=this.top.body.frame()
    const hinge=this.hinge.angle,span=staff.reach+this.hinge.travel
    const pivot=pivotOf(upper),arm=armOf(upper,hinge),slide=child(arm,span,0,0)
    Object.assign(plan,{lower,upper,pivot,arm,slide,hinge,span,extension:this.hinge.travel/staff.play,seat:this.seat})
    const {carrier:c}=plan
    if(c.drawn>=0&&(c.topShift<.117||c.footShift<.117||this.top.inRack||this.bottom.inRack)){
      const out=(pole:Pole)=>pole.inRack?clamp(origin(pole.body.frame()).sub(origin(pole.bed)).dot(V(0,0,1).transformDirection(c.bed)),0,.117):.117
      c.topShift=out(this.top);c.footShift=out(this.bottom)
      shoes(f,c.bed,carrier.upperX,true,c.topShift,c.drawn+3)
      shoes(f,c.bed,carrier.lowerX,false,c.footShift,c.drawn+7)
    }
    plan.carrier.foot=lower
    plan.carrier.top=upper
    const parts=[lower,upper,arm,slide]
    plan.draws.forEach((index,i)=>{if(index>=0)f.instances.set(parts[i].elements,index*24)})
  }
}

export class FlagWork{
  flag?:WorkingFlag
  kit?:CaseWork
  private state?:State
  private age=-1
  private clock=-1
  update(s:State,f:Frame,plan:Plan,crew:(Skeleton|undefined)[],space?:HandSpace){
    const dt=s.age-this.age
    const start=plan.carrier.elapsed-unpackDelay
    const skip=this.state!==s||dt<0||dt>.48||plan.clock<this.clock
    this.state=s
    this.age=s.age
    this.clock=plan.clock
    if(skip||s.phase!=='eva'||plan.carrier.elapsed< -1.6)this.kit=undefined
    if(s.phase==='eva'&&plan.carrier.elapsed>=-1.6&&(plan.carrier.elapsed<11.5||this.kit&&!this.kit.ready)){
      if(!this.kit)this.kit=new CaseWork(plan.carrier)
      this.kit.update(plan.carrier,f,skip?0:dt,crew[0],space)
      plan.wrapper=plan.carrier.wrapper
    }
    if(s.phase!=='eva'||start<4.7||plan.clock>25&&(!this.flag||skip)){
      this.flag=undefined
      return
    }
    if(!this.flag||skip){
      this.flag=new WorkingFlag(plan)
      // Reacquire the actual handle in the displayed pose. A walking
      // glove can cover more than a grip width before the next frame.
      if(!this.kit||this.kit.ready)this.flag.advance(plan,0,crew,space)
    }else if(dt>0&&(!this.kit||this.kit.ready))this.flag.advance(plan,dt,crew,space)
    this.flag.draw(plan,f)
  }
}
