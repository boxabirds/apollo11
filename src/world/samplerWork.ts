import type {Matrix4} from 'three'
import {M,V,X,child,type Frame} from '../gpu/geometry.ts'
import {pocketDimensions as p} from '../data/pocket.ts'
import {MOON_G} from '../flight/dynamics.ts'
import {earlyMass,sweepCenters} from '../flight/fieldwork.ts'
import {clamp} from '../flight/math.ts'
import type {State} from '../flight/state.ts'
import {ground} from '../flight/terrain.ts'
import type {Pocket} from './thighPocket.ts'
import {folded,headroom} from './thighPocket.ts'
import {type contingency,buried,droppedRing,toss,ringSpec,hoopParts,fallen,handleSpec,loosen,shaftTip,stick} from './contingency.ts'
import {pos,origin} from './fieldKit.ts'
import {loose,release} from './loose.ts'
import {Guide} from './guide.ts'
import {assemble,rodMass,boxMass} from './handLoad.ts'
import {tubeBetween,drum} from './contactGeometry.ts'
import {type Hands,pickup,type Bench} from './handling.ts'
import type {HandSpace} from './handSpace.ts'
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

function links(first:number,spread:number,hoop:boolean){
  const parts=[teeth,spine]
  let a=M(0,-.193)
  for(let i=0;i<4;i++){
    const k=i%2?-1:1,h=k*p.foldRadius
    const b=child(a,0,0,h,-k*Math.PI*(1-(i===0?first:spread))).multiply(M(0,i===3?-.076:-.208,-h))
    if(i<3)parts.push(tubeBetween(origin(a),origin(b),.009))
    a=b
  }
  if(hoop)parts.push(drum(.054,.0035,a.multiply(X(Math.PI/2))))
  return parts
}

// A moving joint under a bounded opening moment. The first pin allows
// the T to rotate out of the stack. The remaining clevises open together
// only once the other glove has taken the T. Weight acts about each pin.
class Knuckle{
  speed=0
  private prior?:number
  constructor(public q:number){}
  turn(dt:number,aim:number,held:boolean,gravity:number,limit:number){
    if(dt<=0||this.q>=1)return
    const start=this.prior??aim
    const v=(aim-start)/dt
    this.prior=aim
    const n=Math.ceil(dt*120),h=dt/n
    for(let i=0;i<n;i++){
      const target=start+v*i*h
      const effort=held?clamp(1700*(target-this.q)+69*(v-this.speed),-65,65):0
      this.speed+=h*(gravity+effort-1.41*this.speed)
      this.q+=h*this.speed
      if(this.q<=0||this.q>=limit){this.q=clamp(this.q,0,limit);this.speed=0}
      if(held&&target>=limit-.001&&this.q>limit-.011){this.q=limit;this.speed=0}
    }
  }
}

export class Sampler{
  readonly rail:Guide
  readonly first:Knuckle
  readonly spread:Knuckle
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
    this.first=new Knuckle(first)
    this.spread=new Knuckle(unfold)
    this.exposed=elapsed>=3.192
    this.separated=plan.t>=17.863
    if(plan.t>=19.801)this.planted=plan.grip
    for(const [j,t] of sweepCenters.entries())if(plan.t>=t)this.cuts.add(j)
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
      this.body=bench.run({name:'folding sampler',mass:foldedMass,parts:links(0,0,true)},
        {aim:m,hands:[tab]},space)
      return this.body.frame
    }
    const a=s.astronaut
    if(this.planted){
      if(a.knockedAt<0)return this.planted
      const stake=child(this.planted,0,-shaftTip,0)
      return loose({key:'samplerHandle',spec:handleSpec,age:s.age-a.knockedAt,
        frame:u=>loosen(stake,u),from:fallen})
    }
    const prior=this.body,first=this.first,spread=this.spread
    const held=(i:number)=>prior?.active.some(g=>g.id===i)??false
    const hinge=prior?.frame??plan.grip
    const gravity=1.5*MOON_G*hinge.elements[9]/Math.PI
    if(elapsed>=4.53&&(first.q>0||held(1)))first.turn(dt,plan.first,held(0)||held(1),gravity/.193,held(0)||first.q>.595?1:.595)
    if(t>=3.319&&first.q>.79&&(spread.q>0||held(0)))spread.turn(dt,plan.unfold,held(0),-gravity/.632,1)
    const hoop=!this.separated
    const parts=links(first.q,spread.q,hoop)
    const hands=[]
    if(elapsed<5.952)hands.push({...hook(rigs),attachment:flip(first.q),play:.025})
    if(elapsed>=5.29&&t<20.77)hands.push({...pickup(rigs,0,V(0,-.079),y,.0086),torque:9,play:.001})
    const fill=this.payload??this.cuts.size/sweepCenters.length
    const short=spread.q<.86
    if(!short&&hoop&&fill&&!held(0)&&prior){
      parts.push(tubeBetween(V(0,-.893,-.053),V(0,-.893,-.118),.046))
    }
    const mass=short?(first.q<.05?foldedMass:assemble(top,boxMass(.34,.1,.22,.12,pos(flip(first.q),0,-.09,.032)))):hoop?charges[Math.round(fill*100)]:handleMass
    const planting=this.separated&&t>=18.4&&t<20.77
    const resistance=planting?buried+.009:hoop&&held(0)?.017:0
    const body=bench.run({name:'folding sampler',mass,parts},{
      aim:plan.grip,hands,
      ground:(x,z)=>ground(x,z)-resistance,
    },space)
    this.body=body
    if(planting&&held(0)){
      const point=child(body.frame,0,-shaftTip,0)
      if(touching(point)< -buried+.002&&point.elements[5]>.988)this.planted=body.frame
    }
    return body.frame
  }
  draw(f:Frame,plan:Plan,frame:Matrix4){
    const aim=plan.handle
    plan.grip=frame
    plan.first=this.first.q
    plan.unfold=this.spread.q
    plan.handle=stick(f,frame,plan.unfold,plan.first)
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
