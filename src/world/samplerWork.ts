import type {Matrix4,Vector3} from 'three'
import {M,V,X,child,type Frame} from '../gpu/geometry.ts'
import {pocketDimensions as p} from '../data/pocket.ts'
import {earlyMass,sweepCenters} from '../flight/fieldwork.ts'
import {clamp} from '../flight/math.ts'
import type {State} from '../flight/state.ts'
import {ground} from '../flight/terrain.ts'
import type {Pocket} from './thighPocket.ts'
import {folded,headroom} from './thighPocket.ts'
import {type contingency,letGo,buried,droppedRing,toss,ringSpec,hoopParts,fallen,freed,handleSpec,loosen,shaftTip,stick} from './contingency.ts'
import {pos,origin} from './fieldKit.ts'
import {hardware,loose,release,replayDrop} from './loose.ts'
import type {Folding} from './sectionChain.ts'
import {pressurePoint} from './gripJoint.ts'
import {Guide} from './guide.ts'
import {assemble,rodMass,boxMass} from './handLoad.ts'
import {tubeBetween,drum} from './contactGeometry.ts'
import {type Hands,pickup,type Bench} from './handling.ts'
import type {HandSpace} from './handSpace.ts'
import {attitude} from './gripJoint.ts'
import type {Workpiece} from './workpiece.ts'

type Plan=ReturnType<typeof contingency>
const x=V(1),y=V(0,1)
const hook=(rigs:Hands)=>pickup(rigs,1,V(0,.063,.035),x,.01,.022)
const sleeve=(bay:Pocket,height:number)=>child(bay.pocket,.044,height,0,0,-Math.PI/2)
const flip=(theta:number)=>M(0,-.193,p.foldRadius).multiply(X(theta*Math.PI)).multiply(M(0,.193,-p.foldRadius))
const handleMass=rodMass(.4,shaftTip,V(0,-.39))
const top=rodMass(.12,.195,V(0,-.09))
const foldedMass=boxMass(.44,.114,.22,.11,V(0,-.09,.034))
const charges=Array.from({length:101},(_,n)=>assemble(handleMass,
  boxMass(.052,.1,.1,.018,V(0,-.893)),boxMass(earlyMass*n/100,.093,.093,.14,V(0,-.893,-.1))))
const teeth=tubeBetween(V(-.054),V(.054),.009)
const spine=tubeBetween(V(),V(0,-.193),.0086)
const touching=(m:Matrix4)=>m.elements[13]-ground(m.elements[12],m.elements[14])

function links(open:readonly number[],hoop:boolean){
  const parts=[teeth,spine]
  let a=M(0,-.193)
  for(let i=0;i<4;i++){
    const k=i%2?-1:1,h=k*p.foldRadius
    const b=child(a,0,0,h,-k*Math.PI*(1-open[i])).multiply(M(0,i===3?-.076:-.208,-h))
    if(i<3)parts.push(tubeBetween(origin(a),origin(b),.009))
    a=b
  }
  if(hoop)parts.push(drum(.054,.0035,a.multiply(X(Math.PI/2))))
  return parts
}

// S68-54939 shows four tubes and the ring, each with a plug that seats in the next, and a cord
// through them to the T. No source found says how the joints locked. Here each joint is a pin
// that turns freely and catches when it comes straight. All the numbers are estimates.
const tube=.07,ring=.03+.052 // kg, one tube, and the ring with the empty bag
const stem=.208,collar=.076 // m, as drawn by stick() in contingency.ts
export const folding:Folding={offset:p.foldRadius,wear:{dry:.0015,drag:.0015,catches:.05},sections:[
  ...Array.from({length:3},()=>({length:stem,radius:.0086,mass:tube})),{length:collar,radius:.009,mass:ring,ring:[.0035,.054]}
]}
const hanging=assemble(top,boxMass(3*tube+ring,.02,.02,.02,V(0,-.193)))
const lower=(grip:Matrix4)=>child(grip,0,-.193,0)
// For a jump into the middle of it, on the clock of the job: both gloves have it from here,
// so far is it open as the left lets go, and by then it hangs straight.
const bothHold=5.28,atRelease=[.595,0,0,0],hangsStraight=7.15
const runOnRate=120 // steps per second, as the solver's own
// The hand that let go is clear of the parts at this distance, m.
const clearOfHand=.16
// Where the left glove holds the bundle, about the first joint.
const inGlove={y:.063+.193,z:.035-p.foldRadius}
/** How far the first joint is open when the bundle is at this place, seen from the grip. */
const openedTo=(at:Vector3)=>clamp((Math.atan2(at.z-p.foldRadius,at.y+.193)-Math.atan2(inGlove.z,inGlove.y))/Math.PI)

export class Sampler{
  readonly rail:Guide
  /** How far each joint has opened, from the grip down: 0 folded, 1 straight. */
  open:number[]
  private earlier?:{top:Matrix4,open:number[],dt:number}
  private falling=false
  /** Each glove has its own part: the left the bundle, the right the grip. */
  private shared=false
  /** After a jump: for how long the parts have been falling, s. */
  private fallen=0
  /** How long ago the kick was in the last picture, s. */
  private kicked=Infinity
  payload?:number
  exposed:boolean
  separated:boolean
  planted?:Matrix4
  body?:Workpiece
  readonly cuts=new Set<number>()
  constructor(plan:Plan){
    const {elapsed,bay,first,unfold,grip}=plan
    const h=origin(grip).applyMatrix4(bay.pocket.clone().invert()).y
    this.rail=new Guide(clamp(h,.099,.361))
    // A jump to just after he let go runs the fall on from there (`settle`).
    const falling=elapsed>=letGo&&elapsed<hangsStraight
    this.open=falling?[...atRelease]:elapsed>=letGo?[1,1,1,1]:[first,unfold,unfold,unfold]
    if(falling)this.fallen=elapsed-letGo
    this.shared=elapsed>=bothHold&&elapsed<letGo
    this.exposed=elapsed>=3.192
    this.separated=plan.t>=17.863
    if(plan.t>=19.801)this.planted=plan.grip
    for(const [j,t] of sweepCenters.entries())if(plan.t>=t)this.cuts.add(j)
  }
  /** How the boot sends the handle on: as it went in the last picture. */
  private sentOff(frame:(age:number)=>Matrix4,age:number,dt:number){
    const center=V(0,-shaftTip/2),[before,after]=[age-dt,age].map(frame)
    const velocity=pos(after,center.x,center.y,center.z).sub(pos(before,center.x,center.y,center.z)).divideScalar(dt)
    const turn=attitude(after).multiply(attitude(before).invert()).normalize()
    if(turn.w<0)turn.set(-turn.x,-turn.y,-turn.z,-turn.w)
    const sine=Math.hypot(turn.x,turn.y,turn.z)
    const angular=V(turn.x,turn.y,turn.z).multiplyScalar(sine?2*Math.atan2(sine,turn.w)/(sine*dt):0)
    return {center,velocity,angular}
  }
  run(bench:Bench,s:State,plan:Plan,bay:Pocket,rigs:Hands,space:HandSpace){
    const {t,elapsed}=plan,dt=bench.dt
    if(!this.exposed){
      const tab=hook(rigs)
      const cap=headroom(bay.angle,.044+folded.inner)-folded.high-.001
      const stop=Math.min(.361,cap)
      const hand=elapsed<3.27&&bay.angle>1.4?[tab]:[]
      this.rail.drive(dt,{frame:h=>sleeve(bay,h),hands:hand,range:[.099,stop],rate:.45,
        free:{com:V(0,-.093),inertia:1}})
      const clear=this.rail.q+folded.low>p.mouth+.014
      const m=sleeve(bay,this.rail.q)
      if(!clear||!this.rail.active.length)return m
      this.exposed=true
      this.body=bench.run({name:'folding sampler',mass:foldedMass,parts:links([0,0,0,0],true)},
        {aim:m,hands:[tab]},space)
      return this.body.frame
    }
    const a=s.astronaut
    if(this.planted){
      if(a.knockedAt<0)return this.planted
      const stake=child(this.planted,0,-shaftTip,0)
      const age=s.age-a.knockedAt,frame=(u:number)=>loosen(stake,u)
      const kicked=this.kicked<freed&&age>=freed&&dt>0
      this.kicked=age
      return loose({key:'samplerHandle',spec:handleSpec,age,frame,from:fallen,
        initial:kicked?this.sentOff(frame,age,dt):undefined})
    }
    const prior=this.body
    const held=(i:number)=>prior?.active.some(g=>g.id===i)??false
    const straight=()=>this.open.every(q=>q===1)
    if(prior&&!straight()){
      const at=lower(prior.frame),world=hardware()
      const left=rigs[0]?.limbs[1]
      if(!this.falling&&held(0)&&left&&elapsed<letGo&&left.curl>.43)this.shared=true
      else if(this.shared){this.shared=false;this.falling=!!world}
      if((held(1)||this.shared)&&!this.falling){
        // The left glove has the bundle. Its thumb starts the grip off the stack.
        if(!this.shared)this.spread(at,plan.first,dt)
      }else if(!world){
        this.open=[plan.first,plan.unfold,plan.unfold,plan.unfold].map((q,i)=>Math.max(q,this.open[i]))
      }else{
        const state=world.dangle('folding sampler',folding,at,()=>({open:this.open,earlier:this.earlier??{top:at,open:this.open,dt:0}}))
        this.falling=true
        if(!state||state.caught)this.open=[1,1,1,1]
        else{
          this.open=[...state.open]
          if(!left||origin(left.glove).distanceTo(origin(at))>clearOfHand)state.clear()
        }
      }
    }
    const hoop=!this.separated
    // While they hang free the solver has the lower parts, and they meet things there.
    const loosely=this.falling&&!straight()
    const parts=loosely||this.shared?[teeth,spine]:links(this.open,hoop)
    const hands=[]
    if(elapsed<letGo&&!this.falling&&!this.shared)hands.push({...hook(rigs),attachment:flip(this.open[0]),play:.025})
    if(elapsed>=4.9&&t<20.77)hands.push({...pickup(rigs,0,V(0,-.079),y,.0086),torque:9,play:.001})
    const fill=this.payload??this.cuts.size/sweepCenters.length
    const short=!straight()
    if(!short&&hoop&&fill&&!held(0)&&prior){
      parts.push(tubeBetween(V(0,-.893,-.053),V(0,-.893,-.118),.046))
    }
    const mass=short?(this.shared?top:loosely?hanging:this.open[0]<.05?foldedMass:assemble(top,boxMass(.34,.1,.22,.12,pos(flip(this.open[0]),0,-.09,.032)))):hoop?charges[Math.round(fill*100)]:handleMass
    const planting=this.separated&&t>=18.4&&t<20.77
    const resistance=planting?buried+.009:hoop&&held(0)?.017:0
    const body=bench.run({name:'folding sampler',mass,parts},{
      aim:plan.grip,hands,
      ground:(x,z)=>ground(x,z)-resistance,
    },space)
    this.body=body
    if(this.fallen){
      this.falling=true
      this.settle(s,lower(body.frame),this.fallen)
      this.fallen=0
    }
    const bundle=rigs[0]?.limbs[1]
    if(this.shared&&prior&&bundle){
      // Now the right glove has the grip, and the joint is as far open as the two gloves
      // hold it: from the grip as it is in this frame, or the bundle would lag and shake.
      this.spread(lower(prior.frame),openedTo(pressurePoint(bundle).applyMatrix4(body.frame.clone().invert())),dt)
    }
    if(planting&&held(0)){
      const point=child(body.frame,0,-shaftTip,0)
      if(touching(point)< -buried+.002&&point.elements[5]>.988)this.planted=body.frame
    }
    return body.frame
  }
  /** The fall up to this moment, in a small world of its own, under a hand that keeps still. */
  private settle(s:State,at:Matrix4,time:number){
    replayDrop(s,world=>{
      const start=[...atRelease]
      for(let n=0;n<=time*runOnRate;n++){
        world.begin(1/runOnRate)
        const state=world.dangle('folding sampler',folding,at,()=>({open:start,earlier:{top:at,open:start,dt:0}}))
        world.end([])
        if(!state)return
        this.earlier={top:at,open:this.open,dt:1/runOnRate}
        this.open=state.caught?[1,1,1,1]:[...state.open]
      }
    })
  }
  /** The first joint in the hands, and how it was before, which gives the parts their speed. */
  private spread(before:Matrix4,first:number,dt:number){
    if(dt>0)this.earlier={top:before,open:this.open,dt}
    this.open=[first,0,0,0]
  }
  draw(f:Frame,plan:Plan,frame:Matrix4){
    const aim=plan.handle
    plan.grip=frame
    plan.first=this.open[0]
    plan.unfold=(this.open[1]+this.open[2]+this.open[3])/3
    plan.handle=stick(f,frame,this.open)
    if(!this.separated){
      plan.ring=plan.handle
      plan.pouch=plan.ring
      if(plan.unfold<.99||!this.body?.active.some(g=>g.id===0))return
      if(touching(plan.ring)>.052||origin(plan.ring).distanceTo(origin(aim))>.045)return
      for(const [i,at] of sweepCenters.entries()){
        if(Math.abs(at-plan.t)<.401)this.cuts.add(i)
      }
    }
  }
}

const hoopBody={name:'sample hoop',mass:boxMass(ringSpec.mass,.11,.11,.01),parts:hoopParts}

/** The hoop stays fastened to the pouch until the right glove takes it.
 * When the fingers open the free flight starts with the last velocity
 * of the hoop, including any roll applied during the throw. */
export class SampleHoop{
  flight?:ReturnType<typeof droppedRing>
  at=0
  speed=V()
  private seek:boolean
  constructor(t:number){this.seek=t>21.47}
  get free(){return this.seek||!!this.flight}
  private freeFrame(flight:ReturnType<typeof droppedRing>,age:number){
    return release({key:'samplerRing',spec:ringSpec,initial:flight.initial,age:age-this.at,frame:u=>flight.at(u)})
  }
  step(bench:Bench,s:State,plan:Plan,rigs:Hands,space:HandSpace){
    const {t,ring,pouch}=plan
    if(this.seek)return toss(plan.home,ring,plan.release,t)
    if(this.flight){
      const flight=this.flight
      return this.freeFrame(flight,s.age)
    }
    const source={key:'bag hem',at:pouch}
    const grip={...pickup(rigs,0,V(-.048,-.019,.005),y,.006,0),play:0}
    const body=bench.run(hoopBody,{aim:ring,hands:[grip],source,support:t<=20.767?source:undefined},space)
    const m=body.frame
    if(body.detached&&!body.active.length){
      this.at=s.age
      this.speed.copy(body.body.velocity)
      this.flight=droppedRing(m,this.speed,body.body.spin.clone())
      return this.freeFrame(this.flight,s.age)
    }
    return m
  }
}
