import type {Matrix4} from 'three'
import {V,M,child,type Frame} from '../gpu/geometry.ts'
import {clamp} from '../flight/math.ts'
import {peelStart,peelEnd,secondPin} from '../flight/flagProgram.ts'
import {carrier as c} from '../data/flagKit.ts'
import {stripPose} from '../cloth/flagLiner.ts'
import {pinFrame,pinStop,dropOrigin,hull,coverSpec,detach,type unpackFlag} from './flagCarrier.ts'
import {pos,origin} from './fieldKit.ts'
import {HandLoad,boxMass} from './handLoad.ts'
import {GripJoint,attitude,pressurePoint} from './gripJoint.ts'
import {block} from './contactGeometry.ts'
import type {HandSpace} from './handSpace.ts'
import {RigidDrop} from './rigidDrop.ts'
import {release,retain} from './loose.ts'
import type {Skeleton} from './body.ts'

type Plan=ReturnType<typeof unpackFlag>
const leftSeat=V(c.handleX,c.handleY,.158)
const plate=V(0,.008,.104),loop=V(0,-.108,.084)
const cover=[
  block(.091,c.height*.5,.009,M(0,c.height*.5,.068)),
  ...[-1,1].map(side=>block(.007,c.height*.5,.058,M(.084*side,c.height*.5,.017))),
  ...[c.pinY,c.secondY].map(y=>block(.006,.042,.04,M(c.pinX,y,.204))),
  block(.014,.072,.016,M(c.handleX,c.handleY,.154))
]

/** Two captive plungers, a cover running on a pair of guides, and a
 * flexible liner. These are distinct constraints, in that order. */
export class CaseWork{
  readonly pin=new GripJoint(0)
  readonly catch=new GripJoint(1)
  readonly tab=new GripJoint(1)
  readonly stroke:[number,number]
  opening:number
  private shell?:HandLoad
  private drop?:RigidDrop
  private released=0
  private lastTravel=0
  private loop?:Matrix4
  peeled=false
  stripTime=0
  get off(){return this.opening>=c.guide-.0001}
  get free(){return !!this.drop}
  get ready(){return this.off&&this.peeled}
  constructor(plan:Plan){
    this.stroke=[plan.pull,plan.other]
    this.opening=plan.opening
    this.stripTime=plan.elapsed
    this.peeled=plan.elapsed>=peelEnd
    if(this.off&&plan.elapsed<=secondPin+detach)this.lift(plan.wrapper)
  }
  private lift(frame:Matrix4){
    this.shell=new HandLoad(boxMass(coverSpec.mass,.181,c.height,.123,dropOrigin),frame)
  }
  private letGo(body:HandLoad,t:number){
    this.drop=new RigidDrop(body.frame(),{center:dropOrigin,dimensions:V(.181,c.height,.123),
      hull,velocity:body.velocity.clone(),angular:body.spin.clone()})
    this.released=t
    this.shell=undefined
  }
  private pullPins(bed:Matrix4,t:number,dt:number,crew?:Skeleton){
    const i=t<1.749?0:1
    const hand=crew?.limbs[0]
    const where=pinFrame(bed,this.stroke[i],i?c.secondY:c.pinY)
    if(t>1.3&&t<2||t>3.68){this.pin.release();return}
    const hold=this.pin.drive(hand,where,{point:plate,axis:V(0,1),radius:.0095,half:.036},dt)
    if(!hold||!hand)return
    const point=pressurePoint(hand).applyMatrix4(where.clone().invert())
    const along=point.z-plate.z
    if(Math.hypot(point.x,point.y-plate.y)>.006||hand.curl<.84)return
    this.stroke[i]=clamp(this.stroke[i]+Math.max(0,along),0,c.pinTravel)
  }
  private move(plan:Plan,dt:number,crew?:Skeleton,space?:HandSpace){
    const {bed,elapsed:t}=plan
    if(!this.off)this.pullPins(bed,t,dt,crew)
    const hand=crew?.limbs[1]
    const current=this.shell?.frame()??child(bed,0,0,this.opening)
    const g=this.catch.drive(hand,current,{point:leftSeat,axis:V(0,1),radius:.0125,half:.04},dt,true)
    if(!this.off){
      if(g&&hand){
        const advance=pressurePoint(hand).applyMatrix4(bed.clone().invert()).z-leftSeat.z
        this.opening=pinStop(clamp(advance,0,c.guide),...this.stroke)
        if(this.off){
          this.lift(child(bed,0,0,c.guide))
          this.shell!.velocity.copy(V(0,0,1).transformDirection(bed)).multiplyScalar(this.lastTravel/dt)
        }
        this.lastTravel=this.opening-origin(current).sub(origin(bed)).dot(V(0,0,1).transformDirection(bed))
      }
      return child(bed,0,0,this.opening)
    }
    const body=this.shell
    if(body){
      if(g&&hand){
        g.target=pressurePoint(hand)
        g.rotation=attitude(plan.wrapper)
        body.advance(dt,[g],(b,_,u)=>space?.solve(b,cover,u,'shroud',[1]))
        return body.frame()
      }
      this.letGo(body,t)
    }
    return plan.wrapper
  }
  private peel(plan:Plan,dt:number,crew?:Skeleton){
    const {bed,elapsed:t}=plan
    if(t<peelStart-.43||this.peeled){
      this.stripTime=t
      return
    }
    if(!this.off){this.stripTime=peelStart-.43;return}
    const hand=crew?.limbs[1]
    const strip=this.loop??stripPose(Math.min(this.stripTime,peelEnd))
    const at=bed.clone().multiply(strip)
    const hold=this.tab.drive(hand,at,{point:loop,axis:V(1),radius:.009,half:.028},dt,true)
    if(hold&&hand){
      const target=pressurePoint(hand).applyMatrix4(bed.clone().invert())
      const desired=stripPose(Math.min(t,peelEnd))
      this.loop=desired.setPosition(target.clone().sub(loop.clone().applyQuaternion(attitude(desired))))
      // Feed out rows only as far as the real pull on the loop.
      const high=origin(stripPose(peelStart)),low=origin(stripPose(peelEnd+.332))
      const fraction=clamp((high.y-origin(this.loop).y)/(high.y-low.y))
      this.stripTime=peelStart+(peelEnd+.332-peelStart)*(.5-Math.sin(Math.asin(1-2*fraction)/3))
      if(t<peelStart)this.stripTime=t
      if(this.stripTime>=peelEnd-.012&&t>=peelEnd-.032){
        this.stripTime=t
        this.peeled=true
        this.loop=undefined
        this.tab.release()
      }
    }
  }
  update(plan:Plan,f:Frame,dt:number,crew?:Skeleton,space?:HandSpace){
    const t=plan.elapsed
    let frame=this.drop?plan.wrapper:dt>0?this.move(plan,dt,crew,space):
      this.shell?.frame()??(this.off?plan.wrapper:child(plan.bed,0,0,this.opening))
    if(!this.off||this.shell)retain('flagCase')
    if(this.drop){
      const drop=this.drop,offset=secondPin+detach-this.released
      frame=release({key:'flagCase',spec:coverSpec,initial:drop.initial,age:t-secondPin-detach,
        frame:age=>drop.at(Math.max(0,age+offset))})
    }
    if(dt>0)this.peel(plan,dt,crew)
    plan.wrapper=frame
    plan.pin=pinFrame(frame,this.stroke[0])
    plan.second=pinFrame(frame,this.stroke[1],c.secondY)
    plan.pull=this.stroke[0]
    plan.other=this.stroke[1]
    plan.opening=this.opening
    if(plan.drawn>=0){
      const at=plan.drawn*24
      f.instances.set(frame.elements,at)
      f.instances.set(plan.pin.elements,at+24)
      f.instances.set(plan.second.elements,at+48)
    }
  }
  get handle(){return this.loop}
}
